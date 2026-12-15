import { Addon, CreationFile, File, MulterFile } from "../interfaces";
import { BadRequestError, NotFoundError } from "../tools/errorTypes";
import FileService from "./file.service";
import { WriteConfirmation } from "firestorm-db";
import AddonService from "./addon.service";
import { URL } from "url";

const ACCEPTED_IMAGE_TYPES = ["image/jpeg"];

export default class AddonFileService {
	private readonly fileService = new FileService();
	private readonly addonService = new AddonService();

	private validateImageType(mediaType: string) {
		if (!ACCEPTED_IMAGE_TYPES.includes(mediaType))
			throw new BadRequestError(
				`Incorrect MIME type for input file: got ${mediaType}, expected ${ACCEPTED_IMAGE_TYPES.join(" | ")}`,
			);
	}

	private isNewAddon(addon: Addon) {
		// used to suppress image notifications if an add-on would be pending anyways
		return addon.approval.status === "pending" && addon.approval.reason === "Created add-on";
	}

	public async postHeader(
		idOrSlug: string,
		filename: string,
		multerFile: MulterFile,
	): Promise<File> {
		this.validateImageType(multerFile.mimetype);
		const { buffer } = multerFile;

		const [addonID, addon] = await this.addonService.getAddonFromSlugOrId(idOrSlug);
		const { slug } = addon;

		// try to remove current header
		await this.deleteHeader(String(addonID)).catch(() => {});

		const extension = filename.split(".").pop();
		const uploadLocation = `/images/addons/${slug}/header.${extension}`;

		if (!this.isNewAddon(addon)) {
			// reput pending addon
			addon.approval = {
				status: "pending",
				reviewer: null,
				reason: "Added or updated header image",
			};

			await this.addonService.saveUpdate(addonID, addon);
		}

		// upload file
		await this.fileService.upload(uploadLocation, filename, buffer, true);

		const newFile: CreationFile = {
			name: "header",
			use: "header",
			parent: {
				id: String(addonID),
				type: "addons",
			},
			type: "url",
			source: uploadLocation,
		};

		// add file to db
		// returns file id
		const id = await this.fileService.addFile(newFile);
		return this.fileService.getFileById(id);
	}

	public async postScreenshot(
		idOrSlug: string,
		filename: string,
		multerFile: MulterFile,
	): Promise<File> {
		this.validateImageType(multerFile.mimetype);
		const { buffer } = multerFile;

		const [addonID, addon] = await this.addonService.getAddonFromSlugOrId(idOrSlug);

		// new random name based on time and random part
		const newName = Date.now().toString(36) + Math.random().toString(36).slice(2);

		const extension = filename.split(".").pop();
		const uploadLocation = `/images/addons/${addon.slug}/${newName}.${extension}`;

		if (!this.isNewAddon(addon)) {
			// reput pending addon
			addon.approval = {
				status: "pending",
				reviewer: null,
				reason: `Added screenshot "${filename}"`,
			};

			await this.addonService.saveUpdate(addonID, addon);
		}

		// upload file
		await this.fileService.upload(uploadLocation, filename, buffer, true);

		const newFile: CreationFile = {
			name: `screen${newName}`,
			use: "screenshot",
			parent: {
				id: addonID,
				type: "addons",
			},
			type: "url",
			source: uploadLocation,
		};

		// add file to db
		const id = await this.fileService.addFile(newFile);
		return this.fileService.getFileById(id);
	}

	private async deleteFile(file: File): Promise<[WriteConfirmation, WriteConfirmation]> {
		// I really wish there was a ternary operator for error handling lol
		let source: string;
		try {
			// remove beginning
			source = new URL(file.source).pathname;
		} catch {
			// don't worry it's not important, you tried
			source = file.source;
		}

		return Promise.all([
			// remove file from file service
			this.fileService.removeFileById(file.id),
			// remove actual file
			this.fileService.remove(source),
		]);
	}

	public async deleteScreenshot(
		idOrSlug: string,
		indexOrSlug: number | string,
	): Promise<[WriteConfirmation, WriteConfirmation]> {
		const [addonID] = await this.addonService.getAddonFromSlugOrId(idOrSlug);

		// get existing screenshots
		const files = await this.fileService
			.getFilesByParent({ id: addonID, type: "addons" })
			.catch<File[]>(() => []);
		const screens = files.filter((f) => f.use === "screenshot");

		// find precise screen, by id else by index
		const foundScreen = screens.find((s) => s.id && s.id === String(indexOrSlug));
		const screen = foundScreen || screens[Number(indexOrSlug)];
		if (screen === undefined) throw new NotFoundError("Screenshot not found");

		// can be done live, no need to mark as pending again
		return this.deleteFile(screen);
	}

	public async deleteHeader(idOrSlug: string): Promise<[WriteConfirmation, WriteConfirmation]> {
		const [addonID, addon] = await this.addonService.getAddonFromSlugOrId(idOrSlug);

		addon.approval = {
			reason: "Deleted header image",
			reviewer: null,
			status: "pending",
		};

		// get existing screenshots
		const files = await this.fileService
			.getFilesByParent({ id: addonID, type: "addons" })
			.catch<File[]>(() => []);
		const header = files.find((f) => f.use === "header");

		if (header === undefined) throw new NotFoundError("Header not found");

		// reput pending addon
		addon.approval = {
			status: "denied",
			reviewer: null,
			reason: "Add-on must have a header image",
		};

		// addon is invalid so it makes no sense to notify at this point
		await this.addonService.saveUpdate(addonID, addon, false);
		return this.deleteFile(header);
	}
}
