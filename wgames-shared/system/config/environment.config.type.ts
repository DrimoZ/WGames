import { ApiConfig } from "./api.config.type";
import { AuthenticationConfig } from "./authentication.config.type";
import { DatabaseConfig } from "./database.config.type";
import { NodeEnvEnum } from "./node-env.enum";

export type EnvironmentConfig = {
    dotenvLoaded: boolean;
    nodeEnv: NodeEnvEnum;
    apiConfig: ApiConfig;
    databaseConfig: DatabaseConfig;
    authenticationConfig: AuthenticationConfig;
}