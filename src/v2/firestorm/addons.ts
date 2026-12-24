import firestorm from "firestorm-db";
import { FirestormAddon } from "../interfaces";
import "./config";

export const addons = firestorm.collection<FirestormAddon>("addons");
