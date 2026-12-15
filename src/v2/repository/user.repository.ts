import { ID_FIELD, SearchOption, EditFieldOption, WriteConfirmation } from "firestorm-db";
import { randomBytes } from "crypto";
import { AxiosError } from "axios";
import { APIUser } from "discord-api-types/v10";

import { addons, contributions, users } from "../firestorm";
import {
	Addon,
	Contribution,
	User,
	DatabaseUserUpdate,
	UserProfile,
	UserRepository,
	UserInfo,
} from "../interfaces";
import AddonService from "../service/addon.service";
import { NotFoundError } from "../tools/errorTypes";

const mapUser = (user: Partial<User> & { id: string }): User => ({
	// falsy checking
	id: user.id,
	username: user.username || "",
	bio: user.bio || "",
	uuid: user.uuid || "",
	roles: user.roles || [],
	media: user.media,
	anonymous: user.anonymous || false,
});

export default class UserFirestormRepository implements UserRepository {
	async getNameById(id: string): Promise<UserInfo> {
		const res = await users.get(id);
		return {
			id: res.id,
			username: res.anonymous ? undefined : res.username,
			uuid: res.anonymous ? undefined : res.uuid,
		};
	}

	getRaw(): Promise<Record<string, User>> {
		return users.readRaw();
	}

	async getNames(): Promise<UserInfo[]> {
		const fields = await users.select({ fields: ["id", "username", "uuid", "anonymous"] });
		return Object.values(fields).map(({ id, username, uuid, anonymous }) => {
			if (anonymous) return { id };
			return { id, username, uuid };
		});
	}

	async getUserById(id: string): Promise<User> {
		try {
			const user = await users.get(id);
			return mapUser(user);
		} catch (err: unknown) {
			// prettier error message
			if (err instanceof AxiosError && err.response?.status === 404)
				throw new NotFoundError("User not found");
			throw err;
		}
	}

	async getProfileOrCreate(discordUser: APIUser): Promise<User> {
		const { id, global_name } = discordUser;
		try {
			return await this.getUserById(id);
		} catch (err: unknown) {
			// unrelated issue
			if (!(err instanceof NotFoundError)) throw err;
		}

		const existingUsers = await this.getNames();

		// if discord username is already taken add a few random characters at the end
		const username = existingUsers.some(
			(u) => u.username && u.username.toLowerCase() === global_name?.toLowerCase(),
		)
			? `${global_name}-${randomBytes(3).toString("hex")}`
			: global_name;

		await users.set(id, {
			username: username || "",
			bio: "",
			uuid: "",
			roles: [],
			media: [],
			anonymous: false,
		});

		return this.getUserById(id);
	}

	async getUsersByName(name: string): Promise<User[]> {
		if (!name) throw new TypeError("A name must be provided");

		const foundUsers = await users.search([
			{
				field: "username",
				criteria: name.length < 3 ? "==" : "includes",
				value: name,
				ignoreCase: true,
			},
		]);
		return foundUsers.map(mapUser);
	}

	async getUsersFromRole(role: string, username?: string): Promise<User[]> {
		if (role === "all" && !username) return Object.values(await users.readRaw());

		// direct user search
		if (username) {
			try {
				const user = await this.getUserById(username);
				if (role === "all" || user.roles.includes(role)) return [user];
			} catch (err: unknown) {
				if (!(err instanceof NotFoundError)) throw err;
				// threw NotFoundError, search normally
			}
		}

		const options: SearchOption<User>[] = [];

		if (role !== "all")
			options.push({
				field: "roles",
				criteria: "array-contains",
				value: role,
				ignoreCase: true,
			});

		if (username)
			options.push({
				field: "username",
				criteria: "includes",
				value: username,
				ignoreCase: true,
			});

		const arr = await users.search(options);
		return arr.map(mapUser);
	}

	async transferUserID(oldID: string, newID: string): Promise<WriteConfirmation> {
		const user = await users.get(oldID);
		user[ID_FIELD] = newID;
		users.set(newID, user);

		// update user's contributions
		const rawContributions = await contributions.readRaw();
		const contributionEdits = Object.values(rawContributions)
			.filter((c) => c.authors.includes(oldID))
			.map<EditFieldOption<Contribution>>((c) => ({
				id: c[ID_FIELD],
				field: "authors",
				operation: "set",
				// replace old user with new user and remove duplicates
				value: Array.from(new Set(c.authors.map((id) => (id === oldID ? newID : id)))),
			}));

		if (contributionEdits.length) await contributions.editFieldBulk(contributionEdits);

		// update user's addons
		const rawAddons = await addons.readRaw();
		const addonAuthorEdits = Object.values(rawAddons)
			.filter((a) => a.authors.includes(oldID))
			.map<EditFieldOption<Addon>>((a) => ({
				id: a[ID_FIELD],
				field: "authors",
				operation: "set",
				value: Array.from(new Set(a.authors.map((id) => (id === oldID ? newID : id)))),
			}));

		const addonReviewerEdits = Object.values(rawAddons)
			.filter((a) => a.approval.reviewer === oldID)
			.map<EditFieldOption<Addon>>((a) => ({
				id: a[ID_FIELD],
				field: "approval",
				operation: "set",
				value: { ...a.approval, reviewer: newID },
			}));

		if (addonAuthorEdits.length || addonReviewerEdits.length)
			await addons.editFieldBulk([...addonAuthorEdits, ...addonReviewerEdits]);

		// remove user after set succeeds (prevent accidentally deleting user)
		return users.remove(oldID);
	}

	getRoles(): Promise<string[]> {
		return users.values({ field: "roles", flatten: true });
	}

	async getContributionsById(id: string): Promise<Contribution[]> {
		const u = await users.get(id);
		return u.contributions();
	}

	async getAddonsById(id: string): Promise<Addon[]> {
		const u = await users.get(id);
		return u.addons();
	}

	async getAddonsApprovedById(id: string): Promise<Addon[]> {
		const arr = await this.getAddonsById(id);
		return arr.filter((el) => el.approval.status === "approved");
	}

	async update(id: string, user: DatabaseUserUpdate): Promise<User> {
		const current: User | Record<string, never> = await this.getUserById(id).catch(() => ({}));

		// make sure optional fields don't get randomly removed
		// if creating it just spreads an empty object so nothing happens
		await users.set(id, { ...current, ...user });
		return this.getUserById(id);
	}

	async remove(id: string): Promise<WriteConfirmation[]> {
		const rawAddons = await addons.readRaw();
		const { addonsToTransfer, addonsToDelete } = Object.values(rawAddons)
			.filter((a) => a.authors.includes(id))
			.reduce<{ addonsToTransfer: Addon[]; addonsToDelete: Addon[] }>(
				(acc, cur) => {
					// delete addons that are only owned by the deleted user
					if (cur.authors.length === 1) acc.addonsToDelete.push(cur);
					// remove user from addons with multiple authors
					else acc.addonsToTransfer.push(cur);
					return acc;
				},
				{ addonsToTransfer: [], addonsToDelete: [] },
			);

		const proms: Promise<WriteConfirmation>[] = [users.remove(id)];
		if (addonsToTransfer.length)
			proms.push(
				addons.editFieldBulk(
					addonsToTransfer.map((a) => ({
						id: a[ID_FIELD],
						field: "authors",
						operation: "set",
						value: a.authors.filter((c) => c !== id),
					})),
				),
			);

		if (addonsToDelete.length) {
			// need to delete with service to remove files
			const service = new AddonService();
			await Promise.all(addonsToDelete.map((a) => service.remove(a[ID_FIELD])));
		}

		// [remove user, transfer addons]
		return Promise.all(proms);
	}

	async getUserProfiles(searchedUsers: string[]): Promise<UserProfile[]> {
		const u = await users.searchKeys(searchedUsers);
		return u.map(({ id, anonymous, username, bio, uuid, media }) => {
			if (anonymous) return { id };
			return { id, username, uuid, media, bio };
		});
	}
}
