import firestorm from "firestorm-db";
import { FirestormPath, FirestormUse } from "../interfaces";
import { paths } from ".";
import "./config";

export const uses = firestorm.collection<FirestormUse>("uses", (el) => {
	el.getPaths = (): Promise<FirestormPath[]> =>
		paths.search([
			{
				field: "use",
				criteria: "==",
				value: el[firestorm.ID_FIELD],
			},
		]);

	return el;
});
