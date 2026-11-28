import { DatabaseProfile } from "./database-profile.type";

export type DatabaseConfig = {
    readonly profile: DatabaseProfile | undefined;
    readonly canConfigureDatabase: boolean;

    readonly poolMin: number;
    readonly poolMax: number;

    readonly statementTimeoutMs: number;
    readonly queryTimeoutMs: number;
    readonly connectionTimeoutMs: number;
    readonly idleTimeoutMs: number;
    readonly maxUses: number;
    readonly allowExitOnIdle: boolean;

    readonly sslEnabled: boolean;
    readonly sslRejectUnauthorized: boolean;

    readonly slowQueryThresholdMs: number;

    readonly maxRetries: number;
}
