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

/**
 * Payload from updating a user through the studio database page
 * Discord ID already tracked from route parameter
 * todo: probably add media editing capabilities for moderation?
 */
export type DatabaseUserUpdate = Omit<User, "id" | "media">;

/** Basic user information for just reading getting names and nothing else */
export interface UserInfo {
	id?: string;
	username?: string;
	uuid?: string;
}

/** What normal users can access from the API publicly */
export type UserProfile = Partial<Omit<User, "anonymous">>;

export interface UpdateUserProfile extends UserProfile {
	anonymous: boolean;
}

export interface UserStats {
	total: number;
	total_anonymous: number;
	total_roles: number;
	total_per_roles: Record<string, number>;
}

export interface Media {
	type: string;
	link: string;
}

export interface FirestormUser extends User {
	contributions(): Promise<Contribution[]>;
	addons(): Promise<Addon[]>;
}

export interface UserRepository {
	getProfileOrCreate(discordUser: APIUser): Promise<User>;
	getUserProfiles(authors: string[]): Promise<UserProfile[]>;
	getNameById(id: string): Promise<UserInfo>;
	getRaw(): Promise<Record<string, User>>;
	getNames(): Promise<UserInfo[]>;
	getUserById(id: string): Promise<User>;
	getUsersByName(name: string): Promise<User[]>;
	getContributionsById(id: string): Promise<Contribution[]>;
	getAddonsApprovedById(id: string): Promise<Addon[]>;
	getAddonsById(id: string): Promise<Addon[]>;
	update(id: string, user: User): Promise<User>;
	remove(id: string): Promise<WriteConfirmation[]>;
	getUsersFromRole(role: string, username?: string): Promise<User[]>;
	getRoles(): Promise<User["roles"]>;
	transferUserID(oldID: string, newID: string): Promise<WriteConfirmation>;
}
