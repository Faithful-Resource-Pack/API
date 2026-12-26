import { Request as ExRequest } from "express";
import {
	Controller,
	Get,
	Path,
	Request,
	Response,
	Route,
	Security,
	SuccessResponse,
	Tags,
} from "tsoa";
import {
	Addon,
	AddonAll,
	AddonDownload,
	AddonStats,
	AddonStatsAdmin,
	AddonStatus,
	AddonStatusValues,
	File,
	UserInfo,
} from "../interfaces";

import AddonService from "../service/addon.service";
import { NotAvailableError, NotFoundError, PermissionError } from "../tools/errorTypes";
import * as cache from "../tools/cache";
import AddonFileService from "../service/addonFiles.service";

@Route("addons")
@Tags("Add-ons")
export class AddonController extends Controller {
	private readonly service = new AddonService();
	private readonly fileService = new AddonFileService();

	/**
	 * Get all add-ons in the collection
	 */
	@Response<NotFoundError>(404)
	@Response<PermissionError>(403)
	@Security("discord", ["Administrator", "Art Director Council"])
	@Security("bot")
	@Get("raw")
	public getRaw(): Promise<Record<string, Addon>> {
		return this.service.getRaw();
	}

	/**
	 * Get all public add-on statistics
	 */
	@Response<NotAvailableError>(408)
	@Get("stats")
	public getStats(): Promise<AddonStats> {
		return cache.handle("addon-stats", () => this.service.getStats(false));
	}

	/**
	 * Get all public and admin-only add-on statistics
	 */
	@Response<NotFoundError>(404)
	@Response<PermissionError>(403)
	@Security("discord", ["Administrator", "Art Director Council"])
	@Get("stats-admin")
	public getStatsAdmin(): Promise<AddonStatsAdmin> {
		return cache.handle("addon-stats-admin", () => this.service.getStats(true));
	}

	@Get("tags")
	public getTags(): Promise<string[]> {
		return this.service.getTags();
	}

	/**
	 * Get any add-on by ID, status, or slug (needs to be authenticated for non-approved add-on)
	 * @param id_or_slug Requested add-on ID, slug, or status
	 */
	@Response<PermissionError>(403)
	@Security("discord", ["addon:approved", "Administrator", "Art Director Council"])
	@Get("{id_or_slug}")
	public async getAddon(@Path() id_or_slug: string): Promise<Addon | Addon[]> {
		if (AddonStatusValues.includes(id_or_slug as AddonStatus))
			return this.service.getAddonsByStatus(id_or_slug as AddonStatus);
		const addon = await this.service.getAddonFromSlugOrId(id_or_slug);
		return addon;
	}

	/**
	 * Get all author profiles for the given add-on
	 * @param id_or_slug ID or slug of the requested add-on
	 */
	@Response<NotFoundError>(404)
	@Response<PermissionError>(403)
	@Security("discord", ["addon:approved", "Administrator", "Art Director Council"])
	@Get("{id_or_slug}/authors")
	public async getAuthorProfiles(@Path() id_or_slug: string): Promise<UserInfo[]> {
		const [addonID] = await this.service.resolveId(id_or_slug);
		return this.service.getAuthorProfiles(addonID);
	}

	/**
	 * Get add-on and files by ID or slug
	 */
	@Response<NotFoundError>(404)
	@Response<PermissionError>(403)
	@Security("discord", ["addon:approved", "Administrator", "Art Director Council"])
	@Get("{id_or_slug}/all")
	public async getFullAddon(@Path() id_or_slug: string): Promise<AddonAll> {
		const addon = await this.service.getAddonFromSlugOrId(id_or_slug);
		const [authors, files] = await Promise.all([
			this.service.getAuthorProfiles(Number(addon.id)),
			this.fileService.getFiles(Number(addon.id)),
		]);
		return { ...addon, authors, files };
	}

	/**
	 * Get a redirect URL for the requested add-on header
	 * @param id_or_slug ID or slug of the requested add-on
	 */
	@Response<NotFoundError>(404)
	@Response<PermissionError>(403)
	@Security("discord", ["addon:approved", "Administrator", "Art Director Council"])
	@Get("{id_or_slug}/header")
	@SuccessResponse(302, "Redirect")
	public async redirectToHeader(
		@Path() id_or_slug: string,
		@Request() request: ExRequest,
	): Promise<void> {
		const [addonID] = await this.service.resolveId(id_or_slug);
		const header = await this.fileService.getHeader(addonID);
		request.res?.redirect(header.source);
	}

	/**
	 * Get a redirect URL for the requested add-on screenshot
	 * @param id_or_slug ID or slug of the requested add-on
	 * @param index Screenshot index, starting at 0
	 */
	@Response<NotFoundError>(404)
	@Response<PermissionError>(403)
	@Security("discord", ["addon:approved", "Administrator", "Art Director Council"])
	@Get("{id_or_slug}/screenshots/{index}")
	@SuccessResponse(302, "Redirect")
	public async redirectToScreenshot(
		@Path() id_or_slug: string,
		@Path() index: number,
		@Request() request: ExRequest,
	) {
		const [addonID] = await this.service.resolveId(id_or_slug);
		const screenshot = await this.fileService.getScreenshot(addonID, index);
		request.res?.redirect(screenshot.source);
	}

	/**
	 * Get all add-on files by ID or slug
	 */
	@Response<NotFoundError>(404)
	@Response<PermissionError>(403)
	@Security("discord", ["addon:approved", "Administrator", "Art Director Council"])
	@Get("{id_or_slug}/files")
	public async getAddonFiles(@Path() id_or_slug: string): Promise<Addon | File[]> {
		const [addonID] = await this.service.resolveId(id_or_slug);
		return this.fileService.getFiles(addonID);
	}

	/**
	 * Get add-on header image URL by ID or slug
	 * @param id_or_slug ID or slug of the requested add-on
	 * @returns Add-on header image URL
	 */
	@Response<NotFoundError>(404)
	@Response<PermissionError>(403)
	@Security("discord", ["addon:approved", "Administrator", "Art Director Council"])
	@Get("{id_or_slug}/files/header")
	public async getHeaderImage(@Path() id_or_slug: string): Promise<string> {
		const [addonID] = await this.service.resolveId(id_or_slug);
		const header = await this.fileService.getHeader(addonID);
		return header.source;
	}

	/**
	 * Get array of add-on screenshot URLs by ID or slug
	 * @param id_or_slug ID or slug of the requested add-on
	 */
	@Response<NotFoundError>(404)
	@Response<PermissionError>(403)
	@Security("discord", ["addon:approved", "Administrator", "Art Director Council"])
	@Get("{id_or_slug}/files/screenshots")
	public async getScreenshots(@Path() id_or_slug: string): Promise<string[]> {
		const [addonID] = await this.service.resolveId(id_or_slug);
		const screenshots = await this.fileService.getScreenshots(addonID);
		return screenshots.map((f) => f.source);
	}

	/**
	 * Get add-on screenshot URL by ID or slug + index
	 * @param id_or_slug ID or slug of the requested add-on
	 * @param index Screenshot index, starting at 0
	 */
	@Response<NotFoundError>(404)
	@Response<PermissionError>(403)
	@Security("discord", ["addon:approved", "Administrator", "Art Director Council"])
	@Get("{id_or_slug}/files/screenshots/{index}")
	public async getScreenshot(@Path() id_or_slug: string, @Path() index: number): Promise<string> {
		const [addonID] = await this.service.resolveId(id_or_slug);
		const screenshot = await this.fileService.getScreenshot(addonID, index);
		return screenshot.source;
	}

	/**
	 * Get an array of downloads for the requested add-on
	 * @param id_or_slug ID or slug of the requested add-on
	 */
	@Response<NotFoundError>(404)
	@Response<PermissionError>(403)
	@Security("discord", ["addon:approved", "Administrator", "Art Director Council"])
	@Get("{id_or_slug}/files/downloads")
	public async getDownloads(@Path() id_or_slug: string): Promise<AddonDownload[]> {
		const [addonID] = await this.service.resolveId(id_or_slug);
		const downloads = await this.fileService.getDownloads(addonID);
		const uniqueDownloads = downloads.reduce<Record<string, AddonDownload>>((acc, file) => {
			const key = file.name || "Unknown Download";
			acc[key] ||= { key, links: [] };
			acc[key].links.push(file.source);
			return acc;
		}, {});

		return Object.values(uniqueDownloads);
	}
}
