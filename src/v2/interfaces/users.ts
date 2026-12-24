import { WriteConfirmation } from "firestorm-db";
import { APIUser } from "discord-api-types/v10";
import { Contribution } from "./contributions";
import { Addon } from "./addons";

export interface User {
	id: string; // discord user id
	username: string; // username displayed online
	bio: string; // bio displayed on site
	uuid: string; // minecraft profile UUID
	roles: string[]; // user permission roles
	anonymous: boolean; // true if the user is anonymous
	media?: Media[]; // user's social media pages for site
}

/** Payload from updating a user through the normal profile page */
export type UserUpdate = Omit<User, "id" | "roles">;

/**
 * Payload from updating a user through the studio database page
 * todo: probably add media editing capabilities for moderation?
 */
export type DatabaseUserUpdate = Omit<User, "id" | "media">;

/** Basic user representation for addon authors, gallery users, dropdown lists, etc */
export interface UserInfo {
	id: string;
	username?: string;
	uuid?: string;
}

export interface Media {
	type: string;
	link: string;
}

/** not used anywhere anymore, todo: maybe add better stats and add back to dashboard somewhere? */
export interface UserStats {
	total: number;
	total_anonymous: number;
	total_roles: number;
	total_per_roles: Record<string, number>;
}

export interface FirestormUser extends User {
	contributions(): Promise<Contribution[]>;
	addons(): Promise<Addon[]>;
}

export interface UserRepository {
	getRaw(): Promise<Record<string, User>>;
	getInfo(id: string): Promise<UserInfo>;
	getInfoBulk(ids: string[]): Promise<UserInfo[]>;
	getInfoAll(): Promise<UserInfo[]>;
	getUserById(id: string): Promise<User>;
	getUsersByName(name: string): Promise<User[]>;
	getProfileOrCreate(discordUser: APIUser): Promise<User>;
	getContributionsById(id: string): Promise<Contribution[]>;
	getAddonsById(id: string): Promise<Addon[]>;
	getApprovedAddonsById(id: string): Promise<Addon[]>;
	update(id: string, user: User): Promise<User>;
	remove(id: string): Promise<WriteConfirmation[]>;
	getUsersFromRole(role: string, username?: string): Promise<User[]>;
	getRoles(): Promise<User["roles"]>;
	transferUserID(oldID: string, newID: string): Promise<WriteConfirmation>;
}
