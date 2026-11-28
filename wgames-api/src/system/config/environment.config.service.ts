import { ApiConfig, AuthenticationConfig, DatabaseConfig, NodeEnvEnum, EnvironmentConfig } from "@wgames/shared";
import { apiServerConfigService } from "./api-server.config.service";
import { authenticationConfigService } from "./authentication.config.service";
import { databaseConfigService } from "./database.config.service";
import { configService } from "./config.service";
import { loggerService } from "../logger/logger.service";
import { timerService } from "../timer/timer.service";

const JWT_SECRET_PLACEHOLDER = "replace-with-at-least-32-random-characters";

class EnvironmentConfigService {

    // Properties

    private _envConfig: EnvironmentConfig = undefined as unknown as EnvironmentConfig;

    // Life Cycle

    protected constructor() {
        configService.ensureStarted();
    }

    // Interface

    public ensureHasValidConfiguration(): void {
        const config = this.environmentConfig;

        if (!config.dotenvLoaded) {
            loggerService.warn('[ENV CONFIG] Warning: .env file was not loaded. Make sure to create a .env file with the required environment variables.', "CONFIG");
        }

        if (!config.nodeEnv) {
            throw new Error('[ENV CONFIG] NODE_ENV is missing or invalid. Please set NODE_ENV to one of the allowed values (e.g., "production", "development").');
        }

        if (!config.apiConfig) {
            throw new Error('[ENV CONFIG] API configuration is missing or invalid. Please check your environment variables related to the API server.');
        }

        if (!config.authenticationConfig) {
            throw new Error('[ENV CONFIG] Authentication configuration is missing or invalid. Please check your environment variables related to authentication.');
        }

        if (!config.databaseConfig) {
            throw new Error('[ENV CONFIG] Database configuration is missing or invalid. Please check your environment variables related to the database connection.');
        }

        if (configService.isProduction()) {
            this._ensureProductionApiConfig(config.apiConfig);
            this._ensureProductionAuthConfig(config.authenticationConfig);
        }

        loggerService.info('[ENV CONFIG] All required environment configurations are valid.', "CONFIG");
    }

    // Inner Work

    private _ensureProductionApiConfig(apiConfig: ApiConfig): void {
        if (apiConfig.cors.allowedOrigins.length === 0) {
            throw new Error(
                "[ENV CONFIG] PRODUCTION: CORS_ALLOWED_ORIGINS is empty. " +
                "All cross-origin requests would be rejected. Set explicit allowed origins.",
            );
        }

        if (apiConfig.rateLimit.trustedProxies.length === 0) {
            // Warning seulement — certaines architectures exposent l'API directement
            loggerService.warn(
                "[ENV CONFIG] PRODUCTION: HTTP_TRUSTED_PROXIES is not set. " +
                "If running behind a load balancer, client IP resolution will be incorrect " +
                "and rate limiting may be ineffective.",
                "CONFIG",
            );
        }
    }

    private _ensureProductionAuthConfig(authConfig: AuthenticationConfig): void {
        if (authConfig.jwtSecret === JWT_SECRET_PLACEHOLDER) {
            throw new Error(
                "[ENV CONFIG] PRODUCTION: JWT_SECRET is still set to the default placeholder value. " +
                "Generate a cryptographically secure secret of at least 32 characters.",
            );
        }

        if (authConfig.jwtSecret.length < 32) {
            throw new Error(
                `[ENV CONFIG] PRODUCTION: JWT_SECRET is too short (${authConfig.jwtSecret.length} chars). ` +
                "Minimum required length is 32 characters.",
            );
        }
    }

    private _loadConfig(): EnvironmentConfig {
        const timerId = timerService.start("global-env-config-load");
        loggerService.info("[GLOBAL ENVIRONMENT] Loading started", "CONFIG");

        const config: EnvironmentConfig = {
            dotenvLoaded: configService.dotenvLoaded,
            nodeEnv: configService.nodeEnv,
            apiConfig: apiServerConfigService.apiConfig,
            authenticationConfig: authenticationConfigService.authenticationConfig,
            databaseConfig: databaseConfigService.databaseConfig,
        };

        const result = timerService.end(timerId);
        loggerService.info(`[GLOBAL ENVIRONMENT] Successfully loaded in ${result?.formatted}`, "CONFIG");

        return config;
    }

    // Instance

    private static _instance: EnvironmentConfigService;

    public static getInstance(): EnvironmentConfigService {
        if (!EnvironmentConfigService._instance) {
            EnvironmentConfigService._instance = new EnvironmentConfigService();
        }
        
        return EnvironmentConfigService._instance;
    }

    // Getters

    public get environmentConfig(): EnvironmentConfig {
        if (!this._envConfig) {
            this._envConfig = this._loadConfig();
        }
        return this._envConfig;
    }

    public get nodeEnv(): NodeEnvEnum {
        return this.environmentConfig.nodeEnv;
    }

    public get apiConfig(): ApiConfig {
        return this.environmentConfig.apiConfig;
    }

    public get authenticationConfig(): AuthenticationConfig {
        return this.environmentConfig.authenticationConfig;
    }

    public get databaseConfig(): DatabaseConfig {
        return this.environmentConfig.databaseConfig;
    }
}

export const environmentConfigService = EnvironmentConfigService.getInstance();