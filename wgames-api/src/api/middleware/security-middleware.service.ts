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
    
    private readonly _rateLimitStore = new InMemoryRateLimitStore();
    private readonly _rateLimiter: RateLimiter;

    private constructor() {
        const { windowMs, maxRequests } = environmentConfigService.apiConfig.rateLimit;
        const rules = this._buildRateLimitRules(windowMs, maxRequests);
        this._rateLimiter = new RateLimiter(this._rateLimitStore, rules);
    }

    public requestId() {
        return (req: HttpRequest, res: HttpResponse, next: HttpNext): void => {
            const { id, source } = idService.resolve(req.headers["x-request-id"] as string | undefined);

            req.headers["x-request-id"] = id;
            res.setHeader("x-request-id", id);

            // Tells the client the id was generated server-side, useful when tracing.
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
            // JSON-only API, no HTML is ever served.
            contentSecurityPolicy: false,
        });
    }

    public cors() {
        const { allowedOrigins, allowCredentials } = environmentConfigService.apiConfig.cors;

        return cors({
            origin: (origin, callback) => {
                // No Origin means same-origin, a CLI tool or a healthcheck. Allowed on purpose,
                // tighten this if the API ever becomes public.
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
     * Releases the rate limiter cleanup timer. Call it on shutdown.
     */
    public destroy(): void {
        this._rateLimiter.destroy();
    }

    private _buildRateLimitRules(windowMs: number, maxRequests: number): RateLimitRule[] {
        const { trustedProxies, authPathPrefix } = environmentConfigService.apiConfig.rateLimit;

        const getIp = (req: HttpRequest): string => resolveClientIp(req, trustedProxies);

        // Express routing ignores case and trailing slashes, so the limiter must too.
        const prefix = authPathPrefix.toLowerCase();
        const path = (req: HttpRequest): string => req.path.toLowerCase().replace(/\/+$/, "") || "/";

        return [
            {
                // Brute-force protection on auth POSTs.
                windowMs,
                limit: Math.max(5, Math.floor(maxRequests / 3)),
                keyResolver: req => `auth:${getIp(req)}:${path(req)}`,
                applyIf: req => path(req).startsWith(prefix) && req.method === "POST",
            },
            {
                // A person types a guess every few seconds at most. Keyed per IP, not per session,
                // so starting new free games does not reset the count.
                windowMs,
                limit: Math.max(10, Math.floor(maxRequests / 4)),
                keyResolver: req => `guess:${getIp(req)}`,
                applyIf: req => req.method === "POST" && /\/sessions\/[^/]+\/guesses$/.test(path(req)),
            },
            {
                // Auth POSTs count here too, the rule above is stricter so it trips first.
                windowMs,
                limit: Math.max(10, Math.floor(maxRequests / 2)),
                keyResolver: req => `mutation:${getIp(req)}:${path(req)}`,
                applyIf: req => ["POST", "PUT", "PATCH"].includes(req.method),
            },
            {
                windowMs,
                limit: maxRequests,
                keyResolver: req => `global:${getIp(req)}`,
                applyIf: req => path(req) !== "/health",
            },
        ];
    }

    private static _instance: SecurityMiddlewareFactory;

    public static getInstance(): SecurityMiddlewareFactory {
        if (!SecurityMiddlewareFactory._instance) {
            SecurityMiddlewareFactory._instance = new SecurityMiddlewareFactory();
        }
        return SecurityMiddlewareFactory._instance;
    }
}

export const securityMiddlewareFactory = SecurityMiddlewareFactory.getInstance();