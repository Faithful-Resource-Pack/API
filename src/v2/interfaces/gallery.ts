import { Use } from "./uses";
import { MinecraftEdition, MCMETA, Texture, Contribution, PackID, Path } from ".";

export interface GalleryResult {
	id: string;
	name: string;
	tags: string[];
	contribution: Contribution | null; // only latest contribution
	mcmeta: MCMETA | null;
	url: string;
}

export type GalleryEdition = MinecraftEdition | "all";

export interface GalleryModalResult {
	contributions: Contribution[];
	texture: Texture;
	uses: Use[];
	paths: Path[];
	mcmeta: MCMETA;
	urls: Record<PackID, string>;
}
