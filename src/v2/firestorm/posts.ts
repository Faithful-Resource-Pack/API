import firestorm from "firestorm-db";
import { FirestormPost } from "../interfaces";
import "./config";

export const posts = firestorm.collection<FirestormPost>("posts");
