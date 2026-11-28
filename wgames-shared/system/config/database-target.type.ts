import { NodeEnvEnum } from "./node-env.enum";

export type DatabaseTarget = 'LOCAL' | keyof typeof NodeEnvEnum;