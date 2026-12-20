import type { Express } from "express";

export default function startV1(app: Express) {
	app.all("/v1/*route", (_req, res) => {
		res
			.status(410)
			.json({
				message: "Faithful API v1 has been discontinued. Please use v2 for all new endpoints.",
			});
	});

	return app;
}
