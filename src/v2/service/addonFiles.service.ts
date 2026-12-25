import { Addon, CreationFile, File, MulterFile } from "../interfaces";
import { BadRequestError, NotFoundError } from "../tools/errorTypes";
import { WriteConfirmation } from "firestorm-db";
import FileService from "./file.service";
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

	async getFiles(id: number): Promise<File[]> {
		if (Number.isNaN(id) || id < 0) throw new Error("Add-on IDs are integers greater than 0");
		const files = await this.fileService.getFilesByParent({ id, type: "addons" });

		// since this is the source point for all files resolve the urls here so it's done everywhere
		return files.map((f) => {
			if ((f.use === "header" || f.use === "screenshot") && f.source.startsWith("/"))
				f.source = process.env.DB_IMAGE_ROOT + f.source;

			if (
				f.use === "download" &&
				!f.source.startsWith("https://") &&
				!f.source.startsWith("http://")
			)
				f.source = `http://${f.source}`;

			return f;
		});
	}

	async getHeader(id: number): Promise<File> {
		const files = await this.getFiles(id);
		const headerFile = files.find((f) => f.use === "header");
		if (headerFile === undefined) throw new NotFoundError("Header file not found");
		return headerFile;
	}

	async getScreenshots(id: number): Promise<File[]> {
		const files = await this.getFiles(id);
		return files.filter((f) => f.use === "screenshot");
	}

	async getScreenshot(id: number, index: number): Promise<File> {
		const files = await this.getScreenshots(id);
		return files[index];
	}

	async getDownloads(id: number): Promise<File[]> {
		const files = await this.getFiles(id);
		return files.filter((f) => f.use === "download");
	}

	async postHeader(idOrSlug: string, filename: string, multerFile: MulterFile): Promise<File> {
		this.validateImageType(multerFile.mimetype);
		const { buffer } = multerFile;

		const addon = await this.addonService.getAddonFromSlugOrId(idOrSlug);
		const { slug } = addon;

		// try to remove current header
		await this.deleteHeader(String(addon.id)).catch(() => {});

		const extension = filename.split(".").pop();
		const uploadLocation = `/images/addons/${slug}/header.${extension}`;

		if (!this.isNewAddon(addon)) {
			// reput pending addon
			addon.approval = {
				status: "pending",
				reviewer: null,
				reason: "Added or updated header image",
			};

			await this.addonService.saveUpdate(addon.id, addon);
		}

		// upload file
		await this.fileService.upload(uploadLocation, filename, buffer, true);

		const newFile: CreationFile = {
			name: "header",
			use: "header",
			parent: {
				id: String(addon.id),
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

	async postScreenshot(idOrSlug: string, filename: string, multerFile: MulterFile): Promise<File> {
		this.validateImageType(multerFile.mimetype);
		const { buffer } = multerFile;

		const addon = await this.addonService.getAddonFromSlugOrId(idOrSlug);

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

			await this.addonService.saveUpdate(addon.id, addon);
		}

		// upload file
		await this.fileService.upload(uploadLocation, filename, buffer, true);

		const newFile: CreationFile = {
			name: `screen-${newName}`,
			use: "screenshot",
			parent: {
				id: addon.id,
				type: "addons",
			},
			type: "url",
			source: uploadLocation,
		};

		// add file to db
		const id = await this.fileService.addFile(newFile);
		return this.fileService.getFileById(id);
	}

	async deleteFile(file: File): Promise<[WriteConfirmation, WriteConfirmation]> {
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

	async deleteHeader(idOrSlug: string): Promise<[WriteConfirmation, WriteConfirmation]> {
		const addon = await this.addonService.getAddonFromSlugOrId(idOrSlug);

		addon.approval = {
			reason: "Deleted header image",
			reviewer: null,
			status: "pending",
		};

		const header = await this.getHeader(Number(addon.id));

		// reput pending addon
		addon.approval = {
			status: "denied",
			reviewer: null,
			reason: "Add-on must have a header image",
		};

		// addon is invalid so it makes no sense to notify until it's been updated
		await this.addonService.saveUpdate(addon.id, addon, false);
		return this.deleteFile(header);
	}

	async deleteScreenshot(
		idOrSlug: string,
		index: number,
	): Promise<[WriteConfirmation, WriteConfirmation]> {
		const [id] = await this.addonService.resolveId(idOrSlug);

		const screen = await this.getScreenshot(id, index);
		if (screen === undefined) throw new NotFoundError("Screenshot not found");

		// can be done live, no need to mark as pending again
		return this.deleteFile(screen);
	}
}
