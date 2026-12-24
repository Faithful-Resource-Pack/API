import firestorm from "firestorm-db";
import { FirestormPack } from "../interfaces";
import { submissions } from ".";
import "./config";

export const packs = firestorm.collection<FirestormPack>("packs", (el) => {
	el.submission = () => submissions.get(el[firestorm.ID_FIELD]);
	return el;
});
