import { DatabaseTarget } from "./database-target.type";

export type DatabaseProfile = {
  url: string;
  label: string;
  target: DatabaseTarget;
};