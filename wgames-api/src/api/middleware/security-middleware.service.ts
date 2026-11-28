import helmet from "helmet";
import cors from "cors";

import { HttpNext, HttpRequest, HttpResponse } from "../util/http.type";
import { InMemoryRateLimitStore } from "../util/rate-limit-store.class";
import { RateLimiter } from "../util/rate-limiter.class";
import { environmentConfigService } from '../../system/config/environment.config.service'
import { idService } from '../../system/id-resolver/id.service'
import { RateLimitRule } from "../util/rate-limit-rule.type";
import { resolveClientIp } from "../util/client-ip.function";
import { apiResponseBuilder } from "../util/response-builder.class";

class SecurityMiddlewareFactory {
    
    // Properties
    
    private readonly _rateLimitStore = new InMemoryRateLimitStore();
    private readonly _rateLimiter: RateLimiter;

    // Life Cycle

    private constructor() {
        const { windowMs, maxRequests } = environmentConfigService.apiConfig.rateLimit;
        const rules = this._buildRateLimitRules(windowMs, maxRequests);
        this._rateLimiter = new RateLimiter(this._rateLimitStore, rules);
    }

    // Interface

    public requestId() {
        return (req: HttpRequest, res: HttpResponse, next: HttpNext): void => {
            const { id, source } = idService.resolve(req.headers["x-request-id"] as string | undefined);

            req.headers["x-request-id"] = id;
            res.setHeader("x-request-id", id);

            // Permet au client de savoir si son ID a été accepté ou régénéré (utile pour le tracing)
            if (source === "generated") {
                res.setHeader("x-request-id-source", "generated");
            }

            next();
        };
    }

    public helmet() {
        return helmet({
            hidePoweredBy: true,
            crossOriginResourcePolicy: { policy: "cross-origin" },
            // API REST pure : pas de HTML rendu, CSP désactivé explicitement
            contentSecurityPolicy: false,
        });
    }

    public cors() {
        const { allowedOrigins, allowCredentials } = environmentConfigService.apiConfig.cors;

        return cors({
            origin: (origin, callback) => {
                // Pas d'Origin = requête same-origin, outil CLI, healthcheck
                // Accepté intentionnellement — à restreindre si l'API devient publique
                if (!origin) {
                    callback(null, true);
                    return;
                }

                if (allowedOrigins.includes(origin)) {
                    callback(null, true);
                } else {
                    callback(null, false);
                }
            },
            credentials: allowCredentials,
            optionsSuccessStatus: 204,
        });
    }

    public jsonErrorHandler() {
        return (error: unknown, req: HttpRequest, res: HttpResponse, next: HttpNext): void => {
            if (!(error instanceof SyntaxError) || !("body" in error)) {
                next(error);
                return;
            }

            const payload = apiResponseBuilder.error(
                [{ code: "INVALID_JSON", message: "Request body must be valid JSON." }],
                req.headers["x-request-id"] as string | undefined,
            );

            res.status(400).json(payload);
        };
    }

    public rateLimit() {
        return (req: HttpRequest, res: HttpResponse, next: HttpNext): void => {
            const decision = this._rateLimiter.evaluate(req);

            if (!decision) {
                next();
                return;
            }

            res.setHeader("X-RateLimit-Limit", decision.limit.toString());
            res.setHeader("X-RateLimit-Remaining", decision.remaining.toString());
            res.setHeader("X-RateLimit-Reset", decision.resetUnixSeconds.toString());

            if (decision.allowed) {
                next();
                return;
            }

            if (decision.retryAfterSeconds) {
                res.setHeader("Retry-After", decision.retryAfterSeconds.toString());
            }

            const payload = apiResponseBuilder.error(
                [{ code: "RATE_LIMIT_EXCEEDED", message: "Too many requests. Please try again later." }],
                req.headers["x-request-id"] as string | undefined,
            );

            res.status(429).json(payload);
        };
    }

    /**
     * À appeler dans wGamesServer._shutdown() pour libérer le timer de cleanup.
     */
    public destroy(): void {
        this._rateLimiter.destroy();
    }

    // Inner Work

    private _buildRateLimitRules(windowMs: number, maxRequests: number): RateLimitRule[] {
        const { trustedProxies, authPathPrefix } = environmentConfigService.apiConfig.rateLimit;

        // Résolution de l'IP extraite ici pour éviter de recréer la closure dans chaque keyResolver
        const getIp = (req: HttpRequest): string => resolveClientIp(req, trustedProxies);

        // Express routing ignores case and trailing slashes, so the limiter must too.
        const prefix = authPathPrefix.toLowerCase();
        const path = (req: HttpRequest): string => req.path.toLowerCase().replace(/\/+$/, "") || "/";

        return [
            {
                // Règle 1 — Anti brute-force : très strict sur les endpoints d'auth en POST
                windowMs,
                limit: Math.max(5, Math.floor(maxRequests / 3)),
                keyResolver: req => `auth:${getIp(req)}:${path(req)}`,
                applyIf: req => path(req).startsWith(prefix) && req.method === "POST",
            },
            {
                // Règle 2 — Mutations : modéré sur tous les POST/PUT/PATCH hors auth
                // (la règle 1 court-circuite déjà les routes auth, pas besoin de les exclure ici
                //  car les règles sont évaluées dans l'ordre et la règle 1 bloque en premier)
                windowMs,
                limit: Math.max(10, Math.floor(maxRequests / 2)),
                keyResolver: req => `mutation:${getIp(req)}:${path(req)}`,
                applyIf: req => ["POST", "PUT", "PATCH"].includes(req.method),
            },
            {
                // Règle 3 — Globale par IP, healthcheck exclu
                windowMs,
                limit: maxRequests,
                keyResolver: req => `global:${getIp(req)}`,
                applyIf: req => path(req) !== "/health",
            },
        ];
    }

    // Instance

    private static _instance: SecurityMiddlewareFactory;

    public static getInstance(): SecurityMiddlewareFactory {
        if (!SecurityMiddlewareFactory._instance) {
            SecurityMiddlewareFactory._instance = new SecurityMiddlewareFactory();
        }
        return SecurityMiddlewareFactory._instance;
    }
}

export const securityMiddlewareFactory = SecurityMiddlewareFactory.getInstance();