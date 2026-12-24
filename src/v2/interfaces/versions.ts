import { MinecraftEdition } from ".";

export interface NewVersionParam {
	edition: MinecraftEdition;
	template?: string;
	version: string;
}
