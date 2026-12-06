import { config as loadDotenv } from "dotenv";
import {
    ApiConfig,
    AuthenticationConfig,
    DatabaseConfig,
    DatabaseProfile,
    DatabaseTarget,
    NodeEnvEnum,
    TrustedProxy,
    parseBoolean,
    parseInteger,
} from "@wgames/shared";
import { loggerService } from "../logger/logger.service";

/*
 * The whole configuration, read from the environment. Each part is parsed the first time it is read:
 * the logger imports this module, so nothing here may log while the module loads.
 */

const JWT_SECRET_PLACEHOLDER = "replace-with-at-least-32-random-characters";
const DEFAULT_AUTH_PATH_PREFIX = "/api/v1/auth";
const IPV4_PATTERN = /^(\d{1,3}\.){3}\d{1,3}$/;
const CIDR_PATTERN = /^(\d{1,3}\.){3}\d{1,3}\/\d{1,2}$/;

// A missing .env is expected in containers, variables are injected by the orchestrator.
const dotenv = loadDotenv();
const dotenvLoaded = !dotenv.error;

export const nodeEnv = parseNodeEnv(process.env.NODE_ENV);
export const isLocal = process.env.FORCE_LOCAL === "true";
/** Kill switch for every ad on the site, off unless ADS_ENABLED is "true". */
export const adsEnabled = process.env.ADS_ENABLED === "true";
/** Where Uptime Kuma answers on the internal network, and the slug of its public status page. Empty: no status page. */
export const uptimeUrl = (process.env.UPTIME_URL ?? "").trim().replace(/\/+$/, "");
export const uptimeSlug = (process.env.UPTIME_STATUS_SLUG ?? "wgames").trim();

export function isProduction(): boolean {
    return !isLocal && nodeEnv === NodeEnvEnum.PROD;
}

let api: ApiConfig | undefined;
let auth: AuthenticationConfig | undefined;
let database: DatabaseConfig | undefined;

export const config = {
    get api(): ApiConfig {
        return (api ??= parseApiConfig());
    },
    get auth(): AuthenticationConfig {
        return (auth ??= parseAuthConfig());
    },
    get database(): DatabaseConfig {
        return (database ??= parseDatabaseConfig());
    },
};

/**
 * Reads every part once at startup so a bad value stops the server right away,
 * with stricter rules in production.
 */
export function validateConfig(): void {
    if (!dotenvLoaded) {
        loggerService.warn("[CONFIG] .env file was not loaded, using the system environment variables.", "CONFIG");
    }

    const { api, auth } = config;
    void config.database;

    if (isProduction()) {
        if (api.cors.allowedOrigins.length === 0) {
            throw new Error(
                "[CONFIG] PRODUCTION: CORS_ALLOWED_ORIGINS is empty. " +
                "All cross-origin requests would be rejected. Set explicit allowed origins.",
            );
        }

        if (api.rateLimit.trustedProxies.length === 0) {
            // Only a warning: the API may legitimately be exposed directly.
            loggerService.warn(
                "[CONFIG] PRODUCTION: HTTP_TRUSTED_PROXIES is not set. " +
                "If running behind a load balancer, client IP resolution will be incorrect " +
                "and rate limiting may be ineffective.",
                "CONFIG",
            );
        }

        if (!process.env.SMTP_URL?.trim() || !process.env.MAIL_FROM?.trim()) {
            throw new Error("[CONFIG] PRODUCTION: SMTP_URL and MAIL_FROM are required to send password and email links.");
        }
        if (auth.jwtSecret === JWT_SECRET_PLACEHOLDER) {
            throw new Error(
                "[CONFIG] PRODUCTION: JWT_SECRET is still set to the default placeholder value. " +
                "Generate a cryptographically secure secret of at least 32 characters.",
            );
        }
    }

    loggerService.info(`[CONFIG] Loaded (${nodeEnv}${isLocal ? ", local database" : ""}).`, "CONFIG");
}

function parseNodeEnv(raw: string | undefined): NodeEnvEnum {
    if (!raw) {
        console.warn("[CONFIG] NODE_ENV is not set, defaulting to development.");
        return NodeEnvEnum.DEV;
    }

    // Older .env files say PRODUCTION: accepted, then written back lowercase so Express sees it too.
    const value = raw.toLowerCase() as NodeEnvEnum;

    if (!Object.values(NodeEnvEnum).includes(value)) {
        throw new Error(
            `[CONFIG] Invalid NODE_ENV value "${raw}". Allowed values: ${Object.values(NodeEnvEnum).join(", ")}.`,
        );
    }

    process.env.NODE_ENV = value;
    return value;
}

function parseApiConfig(): ApiConfig {
    const cors = parseCorsConfig();

    return {
        port: parseInteger({
            raw: process.env.API_PORT ?? process.env.PORT,
            fallback: 8080,
            variable: "API_PORT/PORT",
            min: 1,
            max: 65535,
        }),
        // The front is the first allowed origin unless said otherwise.
        webUrl: (process.env.WEB_URL?.trim() || cors.allowedOrigins[0] || "http://localhost:4200").replace(/\/$/, ""),
        // Public address of this API with its /api/v1 prefix, for absolute links. Without it, the request host.
        publicUrl: process.env.API_URL?.trim().replace(/\/$/, "") || null,
        cors,
        rateLimit: {
            windowMs: parseInteger({
                raw: process.env.RATE_LIMIT_WINDOW_MS,
                fallback: 60_000,
                variable: "RATE_LIMIT_WINDOW_MS",
                min: 1_000,
                max: 3_600_000,
            }),
            maxRequests: parseInteger({
                raw: process.env.RATE_LIMIT_MAX_REQUESTS,
                fallback: 100,
                variable: "RATE_LIMIT_MAX_REQUESTS",
                min: 1,
                max: 10_000,
            }),
            skipSuccessfulRequests: process.env.RATE_LIMIT_SKIP_SUCCESSFUL === "true",
            trustedProxies: parseTrustedProxies(),
            authPathPrefix: parseAuthPathPrefix(),
        },
    };
}

function parseCorsConfig(): ApiConfig["cors"] {
    const raw = process.env.CORS_ALLOWED_ORIGINS?.trim();
    const allowCredentials = process.env.CORS_ALLOW_CREDENTIALS === "true";

    if (!raw) {
        loggerService.warn("[CONFIG] CORS_ALLOWED_ORIGINS is not set, no origin will be allowed.", "CONFIG");
        return { allowedOrigins: [], allowCredentials };
    }

    // A wildcard combined with credentials would let any site make authenticated calls.
    const allowedOrigins = raw
        .split(",")
        .map(origin => origin.trim())
        .filter(origin => {
            if (origin.length === 0) return false;
            if (origin === "*") {
                loggerService.warn("[CONFIG] The wildcard '*' is not allowed in CORS_ALLOWED_ORIGINS and was removed.", "CONFIG");
                return false;
            }

            try {
                if (new URL(origin).origin === origin) return true;
            } catch {
                // Reported below like any other invalid origin.
            }
            loggerService.warn(
                `[CONFIG] Invalid origin '${origin}' in CORS_ALLOWED_ORIGINS, removed. Expected scheme://host[:port].`,
                "CONFIG",
            );
            return false;
        });

    if (allowedOrigins.length === 0) {
        loggerService.warn("[CONFIG] No valid origin left in CORS_ALLOWED_ORIGINS, cross-origin requests will be rejected.", "CONFIG");
    }

    return { allowedOrigins, allowCredentials };
}

function parseTrustedProxies(): TrustedProxy[] {
    const raw = process.env.HTTP_TRUSTED_PROXIES?.trim();
    if (!raw) return [];

    const proxies: TrustedProxy[] = [];

    for (const entry of raw.split(",").map(e => e.trim()).filter(Boolean)) {
        const [address, prefix] = entry.split("/");
        const validAddress = IPV4_PATTERN.test(address!) && address!.split(".").every(part => Number(part) <= 255);

        if (CIDR_PATTERN.test(entry) && validAddress && Number(prefix) <= 32) {
            proxies.push({ type: "cidr", value: entry });
        } else if (prefix === undefined && validAddress) {
            proxies.push({ type: "ip", value: entry });
        } else {
            loggerService.warn(
                `[CONFIG] Invalid entry '${entry}' in HTTP_TRUSTED_PROXIES, ignored. ` +
                "Expected IPv4 (e.g. 10.0.0.1) or CIDR (e.g. 10.0.0.0/8).",
                "CONFIG",
            );
        }
    }

    return proxies;
}

function parseAuthPathPrefix(): string {
    const raw = process.env.HTTP_AUTH_PATH_PREFIX?.trim();
    if (!raw) return DEFAULT_AUTH_PATH_PREFIX;

    const withSlash = raw.startsWith("/") ? raw : `/${raw}`;
    return withSlash.endsWith("/") ? withSlash.slice(0, -1) : withSlash;
}

function parseAuthConfig(): AuthenticationConfig {
    const jwtSecret = process.env.JWT_SECRET?.trim();

    if (!jwtSecret || jwtSecret.length < 32) {
        throw new Error("JWT_SECRET must be configured with at least 32 characters.");
    }

    return {
        jwtIssuer: process.env.JWT_ISSUER?.trim() || "wgames-api",
        jwtAudience: process.env.JWT_AUDIENCE?.trim() || "wgames-clients",
        jwtSecret,
        accessTokenTtlSeconds: parseInteger({
            raw: process.env.JWT_ACCESS_TOKEN_TTL_SECONDS,
            fallback: 900,
            variable: "JWT_ACCESS_TOKEN_TTL_SECONDS",
            min: 60,
            max: 86_400,
        }),
        refreshTokenTtlSeconds: parseInteger({
            raw: process.env.JWT_REFRESH_TOKEN_TTL_SECONDS,
            fallback: 2_592_000,
            variable: "JWT_REFRESH_TOKEN_TTL_SECONDS",
            min: 3_600,
            max: 31_536_000,
        }),
        passwordHashKeylen: parseInteger({
            raw: process.env.PASSWORD_HASH_KEYLEN,
            fallback: 64,
            variable: "PASSWORD_HASH_KEYLEN",
            min: 32,
            max: 128,
        }),
        passwordScryptCost: parseInteger({
            raw: process.env.PASSWORD_SCRYPT_COST,
            fallback: 16_384,
            variable: "PASSWORD_SCRYPT_COST",
            min: 1_024,
            max: 1_048_576,
        }),
        passwordScryptBlockSize: parseInteger({
            raw: process.env.PASSWORD_SCRYPT_BLOCK_SIZE,
            fallback: 8,
            variable: "PASSWORD_SCRYPT_BLOCK_SIZE",
            min: 1,
            max: 64,
        }),
        passwordScryptParallelization: parseInteger({
            raw: process.env.PASSWORD_SCRYPT_PARALLELIZATION,
            fallback: 5,
            variable: "PASSWORD_SCRYPT_PARALLELIZATION",
            min: 1,
            max: 16,
        }),
    };
}

function parseDatabaseConfig(): DatabaseConfig {
    const poolMin = parseInteger({ raw: process.env.DB_POOL_MIN, fallback: 1, variable: "DB_POOL_MIN", min: 0, max: 100 });
    const poolMax = parseInteger({ raw: process.env.DB_POOL_MAX, fallback: 10, variable: "DB_POOL_MAX", min: 1, max: 200 });

    if (poolMin > poolMax) {
        throw new Error("DB_POOL_MIN cannot be greater than DB_POOL_MAX.");
    }

    const profile = databaseProfile();

    return {
        profile,
        canConfigureDatabase: profile !== undefined,
        poolMin,
        poolMax,
        statementTimeoutMs: parseInteger({
            raw: process.env.DB_STATEMENT_TIMEOUT_MS,
            fallback: 30_000,
            variable: "DB_STATEMENT_TIMEOUT_MS",
            min: 100,
            max: 300_000,
        }),
        queryTimeoutMs: parseInteger({
            raw: process.env.DB_QUERY_TIMEOUT_MS,
            fallback: 30_000,
            variable: "DB_QUERY_TIMEOUT_MS",
            min: 100,
            max: 300_000,
        }),
        connectionTimeoutMs: parseInteger({
            raw: process.env.DB_CONNECTION_TIMEOUT_MS,
            fallback: 10_000,
            variable: "DB_CONNECTION_TIMEOUT_MS",
            min: 100,
            max: 120_000,
        }),
        idleTimeoutMs: parseInteger({
            raw: process.env.DB_IDLE_TIMEOUT_MS,
            fallback: 10_000,
            variable: "DB_IDLE_TIMEOUT_MS",
            min: 100,
            max: 120_000,
        }),
        maxUses: parseInteger({
            raw: process.env.DB_POOL_MAX_USES,
            fallback: 7_500,
            variable: "DB_POOL_MAX_USES",
            min: 1,
            max: 100_000,
        }),
        allowExitOnIdle: parseBoolean({ raw: process.env.DB_ALLOW_EXIT_ON_IDLE, fallback: !isProduction() }),
        sslEnabled: parseBoolean({ raw: process.env.DB_SSL, fallback: isProduction() }),
        sslRejectUnauthorized: parseBoolean({ raw: process.env.DB_SSL_REJECT_UNAUTHORIZED, fallback: false }),
        slowQueryThresholdMs: parseInteger({
            raw: process.env.DB_SLOW_QUERY_THRESHOLD_MS,
            fallback: 500,
            variable: "DB_SLOW_QUERY_THRESHOLD_MS",
            min: 1,
            max: 300_000,
        }),
        maxRetries: parseInteger({ raw: process.env.DB_MAX_RETRIES, fallback: 2, variable: "DB_MAX_RETRIES", min: 0, max: 10 }),
    };
}

/** FORCE_LOCAL wins, then NODE_ENV picks the production or development database. Undefined without its URL. */
function databaseProfile(): DatabaseProfile | undefined {
    const [target, label, url]: [DatabaseTarget, string, string | undefined] = isLocal
        ? ["LOCAL", "Local", process.env.DB_LOCAL_URL]
        : nodeEnv === NodeEnvEnum.PROD
            ? ["PROD", "Production", process.env.DB_PROD_URL]
            : ["DEV", "Development", process.env.DB_DEV_URL];

    return url?.trim() ? { target, label, url } : undefined;
}
