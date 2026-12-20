import "./environment";

import type { Express, NextFunction, Request, Response } from "express";
import { ValidateError } from "tsoa";
import swaggerUi from "swagger-ui-express";
import apiErrorHandler from "api-error-handler";
import { RegisterRoutes } from "../../build/routes";

import { GalleryController } from "./controller/gallery.controller";
import handleError from "./tools/handleError";
import formatSwaggerDoc from "./tools/swagger";
import { cacheDir } from "./tools/cache";

const USE_CACHE = process.env.USE_CACHE === "true";

// purge gallery cache on start (good to prevent huge numbers of cache files sitting there)
if (USE_CACHE) new GalleryController().purgeCache();

export default function startV2(app: Express) {
	RegisterRoutes(app);

	// serve docs
	app.use(
		"/docs",
		swaggerUi.serve,
		swaggerUi.setup(formatSwaggerDoc(app, "./public/swagger.json"), {
			customCssUrl: "/custom.css",
			customJs: ["/auth.js", "/elements.js"],
			swaggerOptions: { tryItOutEnabled: true },
			customSiteTitle: "Faithful API",
			customfavIcon: "https://database.faithfulpack.net/images/branding/logos/favicon.ico",
		}),
	);

	// redirect base url to docs
	app.get("/", (_req, res) => res.redirect("/docs"));

	// handle errors
	app.use((err: unknown, req: Request, res: Response, next: NextFunction) => {
		if (!err) return next();

		// logs and handles errors
		const apiError = handleError(err, req.path, req.method);
		if (err instanceof ValidateError) {
			res
				.status(422)
				.json({
					message: "Validation Failed",
					details: err?.fields,
				})
				.end();
			return;
		}

		apiErrorHandler()(apiError, req, res, next);
		res.end();
	});

	if (USE_CACHE) console.log(`Using cache at ${cacheDir()}`);

	return app;
}
