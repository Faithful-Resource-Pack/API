import "dotenv/config";

import express from "express";
import bodyParser from "body-parser";
import responseTime from "response-time";
import cors from "cors";
import apiErrorHandler from "api-error-handler";

import startV1 from "./v1";
import startV2 from "./v2";

const PORT = process.env.PORT || 8000;

// TODO: find out what the fuck we are doing
const app = express()
	.disable("x-powered-by")
	.use(
		// Use body parser to read sent json payloads
		//! DO NOT DELETE THE BODY PARSER, IT IS USED TO AGGREGATE DATA AND TRANSFORM IT
		//! SPENT 2 HOURS ON THIS SHIT
		bodyParser.json(),
		bodyParser.urlencoded({ extended: true }),
		//! DO NOT DELETE
		responseTime(),
		express.static("public", { extensions: ["html", "xml", "json"] }),
		cors({ origin: "*", allowedHeaders: ["discord", "content-type"] }),
		apiErrorHandler(),
	);

startV1(app);
startV2(app);

// start process
app.listen(PORT, () => {
	console.log(`Using Firestorm database at ${process.env.FIRESTORM_URL}`);
	console.log(`API started at http://localhost:${PORT}`);
});
