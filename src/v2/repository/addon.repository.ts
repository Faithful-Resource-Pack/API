import { WriteConfirmation } from "firestorm-db";
import { addons } from "../firestorm";
import { Addon, AddonRepository, AddonStatus, CreationAddon } from "../interfaces";

export default class AddonFirestormRepository implements AddonRepository {
	getRaw(): Promise<Record<string, Addon>> {
		return addons.readRaw();
	}

	getAddonById(id: number): Promise<Addon> {
		return addons.get(id);
	}

	getAddonByStatus(status: AddonStatus): Promise<Addon[]> {
		return addons.search([
			{
				criteria: "==",
				field: "approval.status",
				value: status,
			},
		]);
	}

	async getAddonBySlug(slug: string): Promise<Addon | undefined> {
		const results = await addons.search([
			{
				criteria: "==",
				field: "slug",
				value: slug,
			},
		]);
		return results[0];
	}

	async create(addon: CreationAddon): Promise<Addon> {
		const id = await addons.add(addon);
		return addons.get(id);
	}

	remove(id: string | number): Promise<WriteConfirmation> {
		return addons.remove(id);
	}

	async update(id: string | number, addon: Addon): Promise<Addon> {
		await addons.set(id, addon);
		return addons.get(id);
	}
}
