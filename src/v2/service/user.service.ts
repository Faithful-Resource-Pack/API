import { WriteConfirmation } from "firestorm-db";
import { APIUser } from "discord-api-types/v10";
import {
	Addon,
	Contribution,
	UpdateUserProfile,
	User,
	UserProfile,
	UserStats,
	UserInfo,
} from "../interfaces";
import UserFirestormRepository from "../repository/user.repository";
import ContributionService from "./contribution.service";
import { BadRequestError } from "../tools/errorTypes";

const MIN_USERNAME_LENGTH = 2;
const MAX_BIO_LENGTH = 160;

export default class UserService {
	private readonly repo = new UserFirestormRepository();
	private readonly contributionService = new ContributionService();

	public getRaw(): Promise<Record<string, User>> {
		return this.repo.getRaw();
	}

	public async getStats(): Promise<UserStats> {
		const allRoles: string[] = [];
		const users = await this.getRaw();
		return Object.values(users).reduce<UserStats>(
			(acc, user) => {
				acc.total++;
				if (user.anonymous) acc.total_anonymous++;

				user.roles.forEach((role) => {
					if (!allRoles.includes(role)) {
						allRoles.push(role);
						acc.total_roles++;
						acc.total_per_roles[role] = 0;
					}
					acc.total_per_roles[role]++;
				});

				return acc;
			},
			{ total: 0, total_anonymous: 0, total_roles: 0, total_per_roles: {} },
		);
	}

	public getNames(): Promise<UserInfo[]> {
		return this.repo.getNames();
	}

	public getNameById(id: string): Promise<UserInfo> {
		return this.repo.getNameById(id);
	}

	public getRoles(): Promise<string[]> {
		return this.repo.getRoles();
	}

	public getUsersFromRole(role: string, username?: string): Promise<User[]> {
		return this.repo.getUsersFromRole(role, username);
	}

	public getUsersByNameOrId(idOrUsername: string): Promise<User | User[]> {
		// can't parse discord ids directly into a number because precision can be lost
		const str = idOrUsername.split("");
		const int = str.map((s) => parseInt(s, 10));
		const same = int.every((i, index) => i.toString() === str[index]);

		return same ? this.getUserById(idOrUsername) : this.getUsersByName(idOrUsername);
	}

	public getUserById(id: string): Promise<User> {
		return this.repo.getUserById(id);
	}

	public getUsersByName(username: string): Promise<User[]> {
		return this.repo.getUsersByName(username);
	}

	public getContributions(id: string): Promise<Contribution[]> {
		return this.repo.getContributionsById(id);
	}

	public async getCurrentContributions(id: string): Promise<Contribution[]> {
		const contributions = await this.contributionService.getCurrent();
		return contributions.filter((contrib) => contrib.authors.includes(id));
	}

	public getUserProfiles(users: string[]): Promise<UserProfile[]> {
		return this.repo.getUserProfiles(users);
	}

	public getAddons(id: string): Promise<Addon[]> {
		return this.repo.getAddonsApprovedById(id);
	}

	public getAllAddons(id: string): Promise<Addon[]> {
		return this.repo.getAddonsById(id);
	}

	public transferUserID(oldID: string, newID: string): Promise<WriteConfirmation> {
		return this.repo.transferUserID(oldID, newID);
	}

	public getProfileOrCreate(user: APIUser): Promise<User> {
		return this.repo.getProfileOrCreate(user);
	}

	public async setProfileById(id: string, body: UpdateUserProfile): Promise<User> {
		// save a request by fetching raw and using property directly
		const users = await this.getRaw();
		const user = users[id];

		const username = (body.username || "").trim();
		if (username.length <= MIN_USERNAME_LENGTH)
			throw new BadRequestError(`Username must be longer than ${MIN_USERNAME_LENGTH} characters`);
		if (
			Object.values(users).some(
				(u) => u.username && u.username.toLowerCase() === username.toLowerCase(),
			)
		)
			throw new BadRequestError("Username must be unique");

		user.username = username;

		const bio = (body.bio || "").trim();
		if (bio.length > MAX_BIO_LENGTH)
			throw new BadRequestError(`Bio cannot be more than ${MAX_BIO_LENGTH} characters`);

		user.bio = bio;

		user.uuid = body.uuid || "";
		user.media = body.media || [];
		user.anonymous = body.anonymous;

		return this.update(id, user);
	}

	public create(id: string, user: User): Promise<User> {
		return this.repo.update(id, user);
	}

	public update(id: string, user: User): Promise<User> {
		return this.repo.update(id, user);
	}

	public remove(id: string): Promise<WriteConfirmation[]> {
		return this.repo.remove(id);
	}
}
