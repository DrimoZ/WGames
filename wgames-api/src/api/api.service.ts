import { RuntimeTarget, TrustedProxy } from "@wgames/shared";
import express, { Express } from "express";
import { Server } from "http";
import cookieParser from "cookie-parser";
import { loggerService } from "../system/logger/logger.service";
import { environmentConfigService } from "../system/config/environment.config.service";
import { securityMiddlewareFactory } from "./middleware/security-middleware.service";
import { createApiRouter } from "./api.router";
import { notFoundHandler } from "./middleware/not-found.middleware";
import { globalErrorHandler } from "./middleware/global-error.middleware";
import { heartbeatService } from "../system/heartbeat/heartbeat.service";
import { refreshTokenRepository } from "../features/user/auth/refresh-token.repository";

const GRACEFUL_SHUTDOWN_TIMEOUT_MS = 8_000;
const API_PREFIX = "/api/v1";

class ApiService implements RuntimeTarget {

    // Properties

    private _app: Express | null = null;
    private _server: Server | null = null;
    private _isShuttingDown = false;

    // Life Cycle

    protected constructor() {}

    // Interface

    public async start(): Promise<void> {
        if (this._server) {
            loggerService.warn("[ApiService] HTTP server is already running.", "HTTP");
            return;
        }

        if (this._isShuttingDown) {
            throw new Error("[ApiService] Cannot start while shutdown is in progress.");
        }

        const { port, rateLimit } = environmentConfigService.apiConfig;

        this._app = this._createApp(rateLimit.trustedProxies);
        this._applyMiddlewares();

        // Nettoyage des tokens expirés toutes les 24h
        heartbeatService.addRecurringTask(
            async () => {
                const deleted = await refreshTokenRepository.cleanup();
                loggerService.info(`[Auth] Cleanup: ${deleted} expired refresh tokens removed.`, "Auth");
            },
            24, "hour",
            new Date(),
            "refresh-token-cleanup",
        );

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

        // 1. Arrêt des timers de sécurité (rate limiter cleanup interval)
        //    Fait en premier pour ne plus accepter de nouvelles évaluations
        securityMiddlewareFactory.destroy();

        // 2. Fermeture du serveur HTTP :
        //    - Stop d'accepter de nouvelles connexions immédiatement
        //    - Laisse les requêtes en cours se terminer dans le délai imparti
        await this._closeServer();

        this._server = null;
        this._app = null;
        this._isShuttingDown = false;

        loggerService.info("[ApiService] Graceful shutdown completed.", "HTTP");
    }

    // Inner Work

    private _createApp(trustedProxies: TrustedProxy[]): Express {
        const app = express();

        app.disable("x-powered-by"); // redondant avec helmet hidePoweredBy mais défense en profondeur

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

        this._app.use(securityMiddlewareFactory.rateLimit());

        this._app.use(express.json({ limit: "1mb" }));
        this._app.use(express.urlencoded({ extended: false, limit: "1mb" }));

        this._app.use(cookieParser());

        this._app.use(securityMiddlewareFactory.jsonErrorHandler());

        this._app.use(API_PREFIX, createApiRouter());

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

    // Instance

    private static _instance: ApiService;

    public static getInstance(): ApiService {
        if (!ApiService._instance) {
            ApiService._instance = new ApiService();
        }
        return ApiService._instance;
    }
}

export const apiService = ApiService.getInstance();