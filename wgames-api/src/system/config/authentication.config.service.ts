import { AuthenticationConfig, parseInteger } from "@wgames/shared";
import { loggerService } from "../logger/logger.service";
import { configService } from "./config.service";

class AuthenticationServiceConfig {
    private _authConfig: AuthenticationConfig = undefined as unknown as AuthenticationConfig;

    constructor() {
        this._loadConfig();
    }

    public reload(): void {
        this._loadConfig();
    }

    private _loadConfig(): void {
        loggerService.info('[AUTHENTICATION] Loading started', "CONFIG");

        configService.ensureStarted();
        
        const jwtSecret = process.env.JWT_SECRET?.trim();

        if (!jwtSecret || jwtSecret.length < 32) {
            throw new Error('JWT_SECRET must be configured with at least 32 characters.');
        }

        this._authConfig = {
            jwtIssuer: process.env.JWT_ISSUER?.trim() || 'wgames-api',
            jwtAudience: process.env.JWT_AUDIENCE?.trim() || 'wgames-clients',
            jwtSecret,
            accessTokenTtlSeconds: parseInteger({
                raw: process.env.JWT_ACCESS_TOKEN_TTL_SECONDS,
                fallback: 900,
                variable: 'JWT_ACCESS_TOKEN_TTL_SECONDS',
                min: 60,
                max: 86_400,
            }),
            refreshTokenTtlSeconds: parseInteger({
                raw: process.env.JWT_REFRESH_TOKEN_TTL_SECONDS,
                fallback: 2_592_000,
                variable: 'JWT_REFRESH_TOKEN_TTL_SECONDS',
                min: 3_600,
                max: 31_536_000,
            }),
            passwordHashKeylen: parseInteger({
                raw: process.env.PASSWORD_HASH_KEYLEN,
                fallback: 64,
                variable: 'PASSWORD_HASH_KEYLEN',
                min: 32,
                max: 128,
            }),
            passwordScryptCost: parseInteger({
                raw: process.env.PASSWORD_SCRYPT_COST,
                fallback: 16_384,
                variable: 'PASSWORD_SCRYPT_COST',
                min: 1_024,
                max: 1_048_576,
            }),
            passwordScryptBlockSize: parseInteger({
                raw: process.env.PASSWORD_SCRYPT_BLOCK_SIZE,
                fallback: 8,
                variable: 'PASSWORD_SCRYPT_BLOCK_SIZE',
                min: 1,
                max: 64,
            }),
            passwordScryptParallelization: parseInteger({
                raw: process.env.PASSWORD_SCRYPT_PARALLELIZATION,
                fallback: 1,
                variable: 'PASSWORD_SCRYPT_PARALLELIZATION',
                min: 1,
                max: 16,
            }),
        } as AuthenticationConfig;

        loggerService.info(`[AUTHENTICATION] Loaded`, "CONFIG");
    }

    public get authenticationConfig(): AuthenticationConfig {
        if (!this._authConfig) {
            this._loadConfig();
        }
        return this._authConfig;
    }
}

export const authenticationConfigService = new AuthenticationServiceConfig();