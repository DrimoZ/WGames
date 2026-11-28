import { DatabaseConfig, DatabaseProfile, DatabaseTarget, parseBoolean, parseInteger } from "@wgames/shared";
import { loggerService } from "../logger/logger.service";
import { timerService } from "../timer/timer.service";
import { environmentConfigService } from "./environment.config.service";
import { configService } from "./config.service";

class DatabaseConfigService {

    // Properties

    private _databaseConfig: DatabaseConfig = undefined as unknown as DatabaseConfig;

    // Life Cycle

    protected constructor() {
        this._loadConfig();
    }

    // Interface

    /**
     * Reloads the database configuration by re-reading environment variables and applying validation.
     */
    public reload(): void {
        this._loadConfig();
    }

    /**
     * Checks if the database can be configured based on the presence and validity of required environment variables.
     */
    public canConfigureDatabase(): boolean {
        try {
            this._parseDatabaseProfile();
            return true;
        } catch {
            return false;
        }
    }

    // Inner Work

    private _loadConfig(): void {
        const timerId = timerService.start("database-config-load");
        loggerService.info('[DATABASE] Loading started', "CONFIG");

        configService.ensureStarted();

        const poolMin = parseInteger({
            raw: process.env.DB_POOL_MIN,
            fallback: 1,
            variable: 'DB_POOL_MIN',
            min: 0,
            max: 100,
        });

        const poolMax = parseInteger({
            raw: process.env.DB_POOL_MAX,
            fallback: 10,
            variable: 'DB_POOL_MAX',
            min: 1,
            max: 200,
        });

        if (poolMin > poolMax) {
            throw new Error('DB_POOL_MIN cannot be greater than DB_POOL_MAX.');
        }

        let profile: DatabaseProfile = undefined as unknown as DatabaseProfile;

        try {
            profile = this._parseDatabaseProfile();
        } catch {}

        this._databaseConfig = {
            profile,
            canConfigureDatabase: this.canConfigureDatabase(),

            poolMin,
            poolMax,

            statementTimeoutMs: parseInteger({
                raw: process.env.DB_STATEMENT_TIMEOUT_MS,
                fallback: 30000,
                variable: 'DB_STATEMENT_TIMEOUT_MS',
                min: 100,
                max: 300000,
            }),

            queryTimeoutMs: parseInteger({
                raw: process.env.DB_QUERY_TIMEOUT_MS,
                fallback: 30000,
                variable: 'DB_QUERY_TIMEOUT_MS',
                min: 100,
                max: 300000,
            }),

            connectionTimeoutMs: parseInteger({
                raw: process.env.DB_CONNECTION_TIMEOUT_MS,
                fallback: 10000,
                variable: 'DB_CONNECTION_TIMEOUT_MS',
                min: 100,
                max: 120000,
            }),

            idleTimeoutMs: parseInteger({
                raw: process.env.DB_IDLE_TIMEOUT_MS,
                fallback: 10000,
                variable: 'DB_IDLE_TIMEOUT_MS',
                min: 100,
                max: 120000,
            }),

            maxUses: parseInteger({
                raw: process.env.DB_POOL_MAX_USES,
                fallback: 7500,
                variable: 'DB_POOL_MAX_USES',
                min: 1,
                max: 100000,
            }),

            allowExitOnIdle: parseBoolean({
                raw: process.env.DB_ALLOW_EXIT_ON_IDLE,
                fallback: !configService.isProduction(),
            }),

            sslEnabled: parseBoolean({
                raw: process.env.DB_SSL,
                fallback: configService.isProduction(),
            }),

            sslRejectUnauthorized: parseBoolean({
                raw: process.env.DB_SSL_REJECT_UNAUTHORIZED,
                fallback: false,
            }),

            slowQueryThresholdMs: parseInteger({
                raw: process.env.DB_SLOW_QUERY_THRESHOLD_MS,
                fallback: 500,
                variable: 'DB_SLOW_QUERY_THRESHOLD_MS',
                min: 1,
                max: 300000,
            }),

            maxRetries: parseInteger({
                raw: process.env.DB_MAX_RETRIES,
                fallback: 2,
                variable: 'DB_MAX_RETRIES',
                min: 0,
                max: 10,
            }),
        } as DatabaseConfig;

        const result = timerService.end(timerId);
        loggerService.info(`[DATABASE] Successfully loaded in ${result?.formatted}`, "CONFIG");
    }

    private _parseDatabaseProfile(): DatabaseProfile {
        const target = process.env.FORCE_LOCAL === 'true' ? 'LOCAL' : environmentConfigService.nodeEnv.toUpperCase();

        if (configService.isProduction() || target === 'PRODUCTION') {
            return this._createDatabaseProfile({
                target: 'PROD',
                label: 'Production' + (target === 'PRODUCTION' ? ' (forced)' : ''),
                url: process.env.DB_PROD_URL,
            });
        }

        if (configService.isDevelopment() || target === 'DEVELOPMENT') {
            return this._createDatabaseProfile({
                target: 'DEV',
                label: 'Development' + (target === 'DEVELOPMENT' ? ' (forced)' : ''),
                url: process.env.DB_DEV_URL,
            });
        }

        if (target && target !== 'LOCAL') {
            throw new Error(
                `Unsupported database target "${target.toString()}".`,
            );
        }

        return this._createDatabaseProfile({
            target: 'LOCAL',
            label: 'Local' + (target === 'LOCAL' ? ' (forced)' : ''),
            url: process.env.DB_LOCAL_URL,
        });
    }

    private _createDatabaseProfile(params: {
        target: DatabaseTarget;
        label: string;
        url?: string;
    }): DatabaseProfile {
        const { target, label, url } = params;
 
        if (!url || url.trim().length === 0) {
            throw new Error(`Missing database URL for target "${target.toString()}".`);
        }
 
        return { target, label, url };
    }

    // Instance

    private static _instance: DatabaseConfigService;

    public static getInstance(): DatabaseConfigService {
        if (!DatabaseConfigService._instance) {
            DatabaseConfigService._instance = new DatabaseConfigService();
        }
        
        return DatabaseConfigService._instance;
    }

    // Getters

    /**
     * Returns the database configuration, including connection details and pooling options. The configuration is loaded lazily on first access.
     */
    public get databaseConfig(): DatabaseConfig {
        if (!this._databaseConfig) {
            this._loadConfig();
        }
        return this._databaseConfig;
    }
}

export const databaseConfigService = DatabaseConfigService.getInstance();