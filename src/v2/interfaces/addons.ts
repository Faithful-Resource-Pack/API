import { WriteConfirmation } from "firestorm-db";
import { File, UserInfo } from ".";

export interface AddonDownload {
	key: string;
	links: string[];
}

export const AddonStatusNotApproved = ["archived", "denied", "pending"] as const;
export const AddonStatusApproved = "approved" as const;
export const AddonStatusValues = [...AddonStatusNotApproved, AddonStatusApproved] as const;

export type AddonNotApproved = (typeof AddonStatusNotApproved)[number];
export type AddonStatus = (typeof AddonStatusValues)[number];

export interface AddonReviewBody {
	status: AddonStatus;
	// when pending => update reason
	// when denied/archived => deny reason
	// when approved => null
	reason: string | null;
}

export interface AddonReview extends AddonReviewBody {
	reviewer: string | null; // reviewer's Discord ID, null if pending
}

export interface CreationAddon {
	name: string; // add-on name (> 5 && < 30)
	slug: string; // used in link (ex: 'https://faithfulpack.net/addons/faithful-3d')
	description: string; // addon description (> 256 && < 4096)
	authors: string[]; // discord users IDs
	options: {
		packs: string[]; // supported packs
		tags: string[]; // add-on tags
		optifine: boolean; // true if the pack require optifine to work properly
	};
	embed_description?: string;
	created?: number;
	last_updated?: number;
	approval: AddonReview;
}

export interface Addon extends CreationAddon {
	id: string;
}

export type AddonDataParam = Pick<
	Addon,
	"name" | "description" | "authors" | "options" | "embed_description"
>;

export interface AddonCreationParam extends AddonDataParam {
	downloads: AddonDownload[];
}

export interface AddonUpdateParam extends AddonCreationParam {
	reason: string;
	slug?: string; // only used for admin edits
}

// need to omit authors to add back the new type
export interface AddonAll extends Omit<Addon, "authors"> {
	authors: UserInfo[];
	files: File[];
}

export interface AddonStats {
	approved: number;
	numbers: Record<string, number>;
}

export interface AddonStatsAdmin extends AddonStats {
	pending: number;
	denied: number;
	archived: number;
}

export interface FirestormAddon extends Addon {
	getFiles(): Promise<File[]>;
	all(): Promise<AddonAll>;
}

export interface AddonRepository {
	getRaw(): Promise<Record<string, Addon>>;
	getAddonById(id: number): Promise<Addon>;
	getAddonBySlug(slug: string): Promise<Addon | undefined>;
	getAddonByStatus(status: AddonStatus): Promise<Addon[]>;
	create(addon: Addon): Promise<Addon>;
	remove(id: string | number): Promise<WriteConfirmation>;
	update(id: string | number, addon: Addon): Promise<Addon>;
}
