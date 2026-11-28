// api-server.config.service.ts
import { ApiConfig, TrustedProxy, parseInteger } from "@wgames/shared";
import { loggerService } from "../logger/logger.service";
import { timerService } from "../timer/timer.service";
import { configService } from "./config.service";

// Variable d'env attendue pour les proxies de confiance.
// Format : liste CSV d'IPs ou CIDRs séparés par des virgules.
// Exemple : HTTP_TRUSTED_PROXIES=10.0.0.1,10.0.0.0/8,172.16.0.0/12
const ENV = {
    PORT:                    "API_PORT",
    PORT_FALLBACK:           "PORT",
    CORS_ORIGINS:            "CORS_ALLOWED_ORIGINS",
    CORS_CREDENTIALS:        "CORS_ALLOW_CREDENTIALS",
    RATE_WINDOW:             "RATE_LIMIT_WINDOW_MS",
    RATE_MAX:                "RATE_LIMIT_MAX_REQUESTS",
    RATE_SKIP_SUCCESS:       "RATE_LIMIT_SKIP_SUCCESSFUL",
    TRUSTED_PROXIES:         "HTTP_TRUSTED_PROXIES",
    AUTH_PATH_PREFIX:        "HTTP_AUTH_PATH_PREFIX",
} as const;

// Regex IPv4 stricte
const IPV4_PATTERN = /^(\d{1,3}\.){3}\d{1,3}$/;
// Regex CIDR IPv4 stricte
const CIDR_PATTERN = /^(\d{1,3}\.){3}\d{1,3}\/\d{1,2}$/;

class ApiServerConfigService {

    // Properties

    private _apiConfig: ApiConfig | undefined = undefined;

    // Life Cycle

    protected constructor() {}

    // Interface

    /**
     * Force le rechargement de la configuration depuis les variables d'environnement.
     * Utile uniquement en dev ou lors de tests. En prod, la config est immuable au démarrage.
     */
    public reload(): void {
        this._apiConfig = undefined;
        loggerService.warn("[API] Configuration reloaded.", "CONFIG");
    }

    // Inner Work

    private _loadConfig(): ApiConfig {
        const timerId = timerService.start("api-config-load");
        loggerService.info("[API] Loading started", "CONFIG");

        configService.ensureStarted();

        const port = parseInteger({
            raw: process.env[ENV.PORT] ?? process.env[ENV.PORT_FALLBACK],
            fallback: 8080,
            variable: `${ENV.PORT}/${ENV.PORT_FALLBACK}`,
            min: 1,
            max: 65535,
        });

        const cors = this._parseCorsConfig();
        const rateLimit = this._parseRateLimitConfig();

        const config: ApiConfig = {
            port,
            cors,
            rateLimit,
        };

        const result = timerService.end(timerId);
        loggerService.info(`[API] Successfully loaded in ${result?.formatted}`, "CONFIG");

        return config;
    }

    private _parseCorsConfig(): ApiConfig["cors"] {
        const raw = process.env[ENV.CORS_ORIGINS]?.trim();
        const allowCredentials = process.env[ENV.CORS_CREDENTIALS] === "true";

        if (!raw || raw.length === 0) {
            loggerService.warn(
                `[API] ${ENV.CORS_ORIGINS} is not set — no origin will be allowed.`,
                "CONFIG",
            );
            return { allowedOrigins: [], allowCredentials };
        }

        // Wildcard explicitement rejeté : dangereux en combinaison avec allowCredentials
        if (raw === "*") {
            loggerService.warn(
                `[API] ${ENV.CORS_ORIGINS}=* is not allowed and will be ignored. ` +
                "Specify explicit origins instead.",
                "CONFIG",
            );
            return { allowedOrigins: [], allowCredentials };
        }

        const allowedOrigins = raw
            .split(",")
            .map(o => o.trim())
            .filter(o => {
                if (o.length === 0) return false;

                if (o === "*") {
                    loggerService.warn(
                        `[API] Wildcard '*' found in ${ENV.CORS_ORIGINS} and was removed.`,
                        "CONFIG",
                    );
                    return false;
                }

                // Validation basique de format origin (scheme + host)
                try {
                    const url = new URL(o);
                    const isValid = url.origin === o;
                    if (!isValid) {
                        loggerService.warn(
                            `[API] Invalid origin '${o}' in ${ENV.CORS_ORIGINS} — removed. ` +
                            "Expected format: scheme://host[:port]",
                            "CONFIG",
                        );
                    }
                    return isValid;
                } catch {
                    loggerService.warn(
                        `[API] Unparseable origin '${o}' in ${ENV.CORS_ORIGINS} — removed.`,
                        "CONFIG",
                    );
                    return false;
                }
            });

        if (allowedOrigins.length === 0) {
            loggerService.warn(
                `[API] No valid origins remain after parsing ${ENV.CORS_ORIGINS}. ` +
                "All cross-origin requests will be rejected.",
                "CONFIG",
            );
        }

        return { allowedOrigins, allowCredentials };
    }

    private _parseRateLimitConfig(): ApiConfig["rateLimit"] {
        const windowMs = parseInteger({
            raw: process.env[ENV.RATE_WINDOW],
            fallback: 60_000,
            variable: ENV.RATE_WINDOW,
            min: 1_000,
            max: 3_600_000,
        });

        const maxRequests = parseInteger({
            raw: process.env[ENV.RATE_MAX],
            fallback: 100,
            variable: ENV.RATE_MAX,
            min: 1,
            max: 10_000,
        });

        const skipSuccessfulRequests = process.env[ENV.RATE_SKIP_SUCCESS] === "true";
        const trustedProxies = this._parseTrustedProxies();
        const authPathPrefix = this._parseAuthPathPrefix();

        return {
            windowMs,
            maxRequests,
            skipSuccessfulRequests,
            trustedProxies,
            authPathPrefix,
        };
    }

    private _parseTrustedProxies(): TrustedProxy[] {
        const raw = process.env[ENV.TRUSTED_PROXIES]?.trim();

        if (!raw || raw.length === 0) {
            loggerService.info(
                `[API] ${ENV.TRUSTED_PROXIES} not set — client IP taken directly from socket (no proxy).`,
                "CONFIG",
            );
            return [];
        }

        const proxies: TrustedProxy[] = [];

        for (const entry of raw.split(",").map(e => e.trim()).filter(Boolean)) {
            if (CIDR_PATTERN.test(entry)) {
                // Validation supplémentaire : le préfixe CIDR doit être entre 0 et 32
                const prefix = parseInt(entry.split("/")[1]!, 10);
                if (prefix < 0 || prefix > 32) {
                    loggerService.warn(
                        `[API] Invalid CIDR prefix in '${entry}' — ignored.`,
                        "CONFIG",
                    );
                    continue;
                }
                proxies.push({ type: "cidr", value: entry });
            } else if (IPV4_PATTERN.test(entry)) {
                // Validation que chaque octet est entre 0 et 255
                const valid = entry.split(".").every(part => {
                    const n = parseInt(part, 10);
                    return n >= 0 && n <= 255;
                });

                if (!valid) {
                    loggerService.warn(
                        `[API] Invalid IPv4 '${entry}' in ${ENV.TRUSTED_PROXIES} — ignored.`,
                        "CONFIG",
                    );
                    continue;
                }

                proxies.push({ type: "ip", value: entry });
            } else {
                loggerService.warn(
                    `[API] Unrecognized proxy entry '${entry}' in ${ENV.TRUSTED_PROXIES} — ignored. ` +
                    "Expected IPv4 (e.g. 10.0.0.1) or CIDR (e.g. 10.0.0.0/8).",
                    "CONFIG",
                );
            }
        }

        loggerService.info(
            `[API] Trusted proxies loaded: ${proxies.length} entries.`,
            "CONFIG",
        );

        return proxies;
    }

    private _parseAuthPathPrefix(): string {
        const raw = process.env[ENV.AUTH_PATH_PREFIX]?.trim();

        const DEFAULT = "/api/v1/auth";

        if (!raw || raw.length === 0) {
            loggerService.info(
                `[API] ${ENV.AUTH_PATH_PREFIX} not set — using default '${DEFAULT}'.`,
                "CONFIG",
            );
            return DEFAULT;
        }

        // Le prefix doit commencer par "/" et ne pas finir par "/"
        const normalized = raw.startsWith("/") ? raw : `/${raw}`;
        const cleaned = normalized.endsWith("/") ? normalized.slice(0, -1) : normalized;

        if (cleaned !== raw) {
            loggerService.warn(
                `[API] ${ENV.AUTH_PATH_PREFIX} normalized from '${raw}' to '${cleaned}'.`,
                "CONFIG",
            );
        }

        return cleaned;
    }

    // Instance

    private static _instance: ApiServerConfigService;

    public static getInstance(): ApiServerConfigService {
        if (!ApiServerConfigService._instance) {
            ApiServerConfigService._instance = new ApiServerConfigService();
        }
        return ApiServerConfigService._instance;
    }

    // Getters

    /**
     * Retourne la configuration API. Chargement lazy au premier accès.
     */
    public get apiConfig(): ApiConfig {
        if (!this._apiConfig) {
            this._apiConfig = this._loadConfig();
        }
        return this._apiConfig;
    }
}

export const apiServerConfigService = ApiServerConfigService.getInstance();