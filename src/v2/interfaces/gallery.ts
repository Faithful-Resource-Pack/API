import { Use } from "./uses";
import { MinecraftEdition, MCMETA, Texture, Contribution, PackID, Path } from ".";

export interface GalleryResult {
	textureID: string;
	useID: string;
	pathID: string;
	name: string;
	tags: string[];
	mcmeta: MCMETA; // unused currently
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
