import helmet from "helmet";
import cors from "cors";
import { rateLimit } from "express-rate-limit";
import type { RequestHandler } from "express";

import { HttpNext, HttpRequest, HttpResponse } from "../util/http.type";
import { config } from '../../system/config/config';
import { idService } from '../../system/id-resolver/id.service'
import { resolveClientIp } from "../util/client-ip.function";
import { apiResponseBuilder } from "../util/response-builder.class";

class SecurityMiddlewareFactory {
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

    /** Accounts, sessions and exports are for one person: no browser or proxy keeps them. */
    public noStore() {
        return (_req: HttpRequest, res: HttpResponse, next: HttpNext): void => {
            res.setHeader("Cache-Control", "no-store");
            next();
        };
    }

    public cors() {
        const { allowedOrigins, allowCredentials } = config.api.cors;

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

    /**
     * One limiter per rule, all per client IP. The stricter ones run last so the X-RateLimit headers
     * show the closest limit.
     */
    public rateLimit(): RequestHandler[] {
        const { windowMs, maxRequests, trustedProxies, authPathPrefix } = config.api.rateLimit;

        const ip = (req: HttpRequest): string => resolveClientIp(req, trustedProxies);

        // Express routing ignores case and trailing slashes, so the limiter must too.
        const prefix = authPathPrefix.toLowerCase();
        const path = (req: HttpRequest): string => req.path.toLowerCase().replace(/\/+$/, "") || "/";

        const limiter = (limit: number, appliesTo: (req: HttpRequest) => boolean, key: (req: HttpRequest) => string) =>
            rateLimit({
                windowMs,
                limit,
                standardHeaders: false,
                legacyHeaders: true,
                skip: req => !appliesTo(req),
                keyGenerator: key,
                // The client IP comes from resolveClientIp, not from Express' trust proxy setting.
                validate: { trustProxy: false, xForwardedForHeader: false },
                handler: (req, res) => {
                    res.status(429).json(apiResponseBuilder.error(
                        [{ code: "RATE_LIMIT_EXCEEDED", message: "Too many requests. Please try again later." }],
                        req.headers["x-request-id"] as string | undefined,
                    ));
                },
            });

        return [
            limiter(maxRequests, req => path(req) !== "/health", req => ip(req)),
            // Auth POSTs count here too, their own rule is stricter so it trips first.
            limiter(
                Math.max(10, Math.floor(maxRequests / 2)),
                req => ["POST", "PUT", "PATCH"].includes(req.method),
                req => `${ip(req)}:${path(req)}`,
            ),
            // A person types a guess every few seconds at most. Keyed per IP, not per session,
            // so starting new free games does not reset the count.
            limiter(
                Math.max(10, Math.floor(maxRequests / 4)),
                req => req.method === "POST" && /\/sessions\/[^/]+\/guesses$/.test(path(req)),
                req => ip(req),
            ),
            // A game started with no cookie and no token creates a guest, a new row in `users`. A person
            // does it once, so an address gets few of them, whatever game it starts.
            limiter(
                Math.max(5, Math.floor(maxRequests / 5)),
                req =>
                    req.method === "POST" &&
                    /^\/api\/v1\/games\/[^/]+\/sessions$/.test(path(req)) &&
                    !req.headers.authorization &&
                    !/(^|;\s*)gid=/.test(req.headers.cookie ?? ""),
                req => ip(req),
            ),
            // Brute-force protection on auth POSTs.
            limiter(
                Math.max(5, Math.floor(maxRequests / 3)),
                req => path(req).startsWith(prefix) && req.method === "POST",
                req => `${ip(req)}:${path(req)}`,
            ),
            // Password guessing: logging in and creating accounts get the tightest limit.
            limiter(
                Math.max(5, Math.floor(maxRequests / 10)),
                req => req.method === "POST" && [`${prefix}/login`, `${prefix}/register`].includes(path(req)),
                req => `${ip(req)}:${path(req)}`,
            ),
        ];
    }
}

export const securityMiddlewareFactory = new SecurityMiddlewareFactory();