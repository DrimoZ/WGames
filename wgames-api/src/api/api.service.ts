import { TrustedProxy } from "@wgames/shared";
import express, { Express } from "express";
import { Server } from "http";
import cookieParser from "cookie-parser";
import { loggerService } from "../system/logger/logger.service";
import { config } from "../system/config/config";
import { securityMiddlewareFactory } from "./middleware/security-middleware.service";
import { createApiRouter } from "./api.router";
import { shortShareRouter } from "./routes/share.route";
import { notFoundHandler } from "./middleware/not-found.middleware";
import { globalErrorHandler } from "./middleware/global-error.middleware";
import { heartbeatService } from "../system/heartbeat/heartbeat.service";
import { refreshTokenRepository } from "../features/user/auth/refresh-token.repository";
import { emailTokenRepository } from "../features/user/auth/email-token.repository";
import { dailyWordRepository } from "../features/game/lexiq/daily-word.repository";
import { parisDateKey } from "../features/game/paris-date.function";
import { hiveRepository } from "../features/game/alveo/hive.repository";
import { userRepository } from "../features/user/user.repository";

const GRACEFUL_SHUTDOWN_TIMEOUT_MS = 8_000;
const INACTIVE_GUEST_DAYS = 30;
/** Accounts with no sign-in and no game for 2 years are deleted, as the privacy policy says. */
const INACTIVE_USER_DAYS = 730;
const API_PREFIX = "/api/v1";
const DAILY_WORDS_DAYS_AHEAD = 30;
const LOW_UNUSED_ANSWERS = 60;

async function scheduleDailyWords(): Promise<void> {
    for (const series of await dailyWordRepository.scheduleAhead(parisDateKey(), DAILY_WORDS_DAYS_AHEAD)) {
        const name = `${series.language} ${series.length} letters`;
        if (series.added > 0) loggerService.info(`[Daily] ${name}: ${series.added} days scheduled.`, "Game");
        if (series.unusedLeft < LOW_UNUSED_ANSWERS) {
            loggerService.warn(`[Daily] ${name}: only ${series.unusedLeft} unused answers left.`, "Game");
        }
    }
    const grids = await hiveRepository.scheduleAhead(parisDateKey(), DAILY_WORDS_DAYS_AHEAD);
    if (grids > 0) loggerService.info(`[Daily] Alveo: ${grids} grids scheduled.`, "Game");
}

class ApiService {
    private _app: Express | null = null;
    private _server: Server | null = null;
    private _isShuttingDown = false;

    public async start(): Promise<void> {
        if (this._server) {
            loggerService.warn("[ApiService] HTTP server is already running.", "HTTP");
            return;
        }

        if (this._isShuttingDown) {
            throw new Error("[ApiService] Cannot start while shutdown is in progress.");
        }

        const { port, rateLimit } = config.api;

        this._app = this._createApp(rateLimit.trustedProxies);
        this._applyMiddlewares();

        heartbeatService.addRecurringTask(
            async () => {
                const deleted = await refreshTokenRepository.cleanup();
                loggerService.info(`[Auth] Cleanup: ${deleted} expired refresh tokens removed.`, "Auth");
            },
            24, "hour",
            new Date(),
            "refresh-token-cleanup",
        );

        heartbeatService.addRecurringTask(
            async () => {
                const deleted = await userRepository.deleteInactiveGuests(INACTIVE_GUEST_DAYS);
                loggerService.info(`[Auth] Cleanup: ${deleted} inactive guests removed.`, "Auth");
            },
            24, "hour",
            new Date(),
            "guest-cleanup",
        );

        heartbeatService.addRecurringTask(
            async () => {
                const deleted = await userRepository.deleteInactiveUsers(INACTIVE_USER_DAYS);
                loggerService.info(`[Auth] Cleanup: ${deleted} inactive accounts removed.`, "Auth");
            },
            24, "hour",
            new Date(),
            "inactive-account-cleanup",
        );

        heartbeatService.addRecurringTask(
            async () => {
                const deleted = await emailTokenRepository.cleanup();
                loggerService.info(`[Auth] Cleanup: ${deleted} used or expired email links removed.`, "Auth");
            },
            24, "hour",
            new Date(),
            "email-token-cleanup",
        );

        heartbeatService.addTimeout(scheduleDailyWords, 0, "daily-word-schedule");
        heartbeatService.addRecurringTask(scheduleDailyWords, 24, "hour", new Date(), "daily-word-schedule");

        await this._listen(port);
    }

    public async stop(): Promise<void> {
        if (this._isShuttingDown) {
            loggerService.warn("[ApiService] Shutdown already in progress.", "HTTP");
            return;
        }

        if (!this._server) {
            loggerService.warn("[ApiService] HTTP server is not running — nothing to stop.", "HTTP");
            return;
        }

        this._isShuttingDown = true;
        loggerService.info("[ApiService] Graceful shutdown started.", "HTTP");

        // Stops accepting connections right away, in-flight requests get until the timeout to finish.
        await this._closeServer();

        this._server = null;
        this._app = null;
        this._isShuttingDown = false;

        loggerService.info("[ApiService] Graceful shutdown completed.", "HTTP");
    }

    private _createApp(trustedProxies: TrustedProxy[]): Express {
        const app = express();

        app.disable("x-powered-by"); // helmet already hides it, kept as defense in depth

        const trustProxySetting = this._resolveTrustProxySetting(trustedProxies);
        app.set("trust proxy", trustProxySetting);

        return app;
    }

    private _resolveTrustProxySetting(trustedProxies: TrustedProxy[]): boolean | string[] {
        if (trustedProxies.length === 0) return false;
        if (trustedProxies.some(p => p.type === "cidr")) return true;
        return trustedProxies
            .filter((p): p is Extract<TrustedProxy, { type: "ip" }> => p.type === "ip")
            .map(p => p.value);
    }

    private _applyMiddlewares(): void {
        if (!this._app) {
            throw new Error("[ApiService] Cannot apply middlewares: Express app is not initialized.");
        }

        this._app.use(securityMiddlewareFactory.requestId());
        this._app.use(securityMiddlewareFactory.helmet());
        this._app.use(securityMiddlewareFactory.cors());
        this._app.use(API_PREFIX, securityMiddlewareFactory.noStore());

        this._app.use(securityMiddlewareFactory.rateLimit());

        // Every body of this API is a few fields: a guess, a name, a password.
        this._app.use(express.json({ limit: "16kb" }));
        this._app.use(express.urlencoded({ extended: false, limit: "16kb" }));

        this._app.use(cookieParser());

        this._app.use(securityMiddlewareFactory.jsonErrorHandler());

        this._app.use(API_PREFIX, createApiRouter());
        this._app.use("/s", shortShareRouter);

        this._app.use(notFoundHandler());

        this._app.use(globalErrorHandler());

        loggerService.info("[ApiService] Middlewares applied.", "HTTP");
    }

    private _listen(port: number): Promise<void> {
        return new Promise((resolve, reject) => {
            if (!this._app) {
                reject(new Error("[ApiService] Cannot listen: Express app is not initialized."));
                return;
            }

            this._server = this._app.listen(port, () => {
                loggerService.info(`[ApiService] HTTP server listening on port ${port}.`, "HTTP");
                resolve();
            });

            this._server.once("error", (error: NodeJS.ErrnoException) => {
                if (error.code === "EADDRINUSE") {
                    reject(new Error(`[ApiService] Port ${port} is already in use.`));
                } else {
                    reject(new Error(`[ApiService] Failed to start HTTP server: ${error.message}`));
                }
            });
        });
    }

    private _closeServer(): Promise<void> {
        return new Promise((resolve, reject) => {
            if (!this._server) {
                resolve();
                return;
            }

            const forceKillTimer = setTimeout(() => {
                loggerService.warn(
                    `[ApiService] Graceful shutdown timed out after ${GRACEFUL_SHUTDOWN_TIMEOUT_MS}ms — forcing close.`,
                    "HTTP",
                );
                this._server?.closeAllConnections?.();
            }, GRACEFUL_SHUTDOWN_TIMEOUT_MS);

            forceKillTimer.unref();

            this._server.close(error => {
                clearTimeout(forceKillTimer);

                if (error) {
                    loggerService.error("[ApiService] Error during server close.", error, "HTTP");
                    reject(error);
                } else {
                    resolve();
                }
            });
        });
    }
}

export const apiService = new ApiService();