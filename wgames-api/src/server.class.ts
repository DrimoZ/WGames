import os from "os";
import { setTimeout as delay } from "timers/promises";
import { environmentConfigService } from "./system/config/environment.config.service";
import { loggerService } from "./system/logger/logger.service";
import { metricsService } from "./system/metrics/metrics.service";
import { heartbeatService } from "./system/heartbeat/heartbeat.service";
import { databaseService } from "./system/database/database.service";
import { runtimeService } from "./system/runtime/runtime.service";
import { apiService } from "./api/api.service";

type ProcessHandlersOptions = {
    onShutdownSignal: (signal: NodeJS.Signals) => Promise<void>;
    onFatalError: (error: unknown) => Promise<void>;
};

const SHUTDOWN_TIMEOUT_MS = 10_000;

class WGamesServer {

    // Properties

    public readonly version: string = "1.0.0";

    private _hasStarted = false;
    private _isShuttingDown = false;

    private readonly _startTime: Date = new Date();
    
    // Life Cycle

    private constructor() {}

    // Interface

    /**
     * Starts the WGames API server by initializing necessary configurations and services.
     * This method should be called once during the application startup process.
     * It ensures that all required environment variables are set and valid before proceeding.
     */
    public async start(): Promise<void> {
        if (this._hasStarted) {
            loggerService.warn("WGamesServer has already been started. Ignoring duplicate start call.", "Main");
            return;
        }

        try {
            // Start Configuration
            environmentConfigService.ensureHasValidConfiguration();

            // Metrics
            metricsService.configure({
                snapshotIntervalMs: 3_600_000, // 1 hour
                maxSnapshotsInMemory: 720, // 30 days worth of hourly snapshots
                maxLifecycleEvents: 1000,
                // onSnapshot: async (snapshot) => await db.metrics.insert(snapshot),
            });

            // Log System Information
            this.logSystemInformation();

            // Register Process Handlers
            this._registerProcessHandlers({
                onShutdownSignal: async signal => {
                    await this._shutdown(`Received ${signal}`);
                    process.exit(0);
                },
                onFatalError: async error => {
                    await this._shutdown("Fatal runtime error", error);
                    process.exit(1);
                },
            });

            await runtimeService.startWithRecovery(databaseService, {
                targetId: "database",
                maxRestartAttempts: 5,
                restartDelayMs: 30_000,
                restartDelayGrowthFactor: 2.5,
                periodicRetry: 60_000 * 60 * 4
            });

            await runtimeService.startWithRecovery(apiService, {
                targetId: "api",
                maxRestartAttempts: 3,
                restartDelayMs: 10_000,
                restartDelayGrowthFactor: 1,
                periodicRetry: 60_000 * 60
            });

            this._hasStarted = true;
            loggerService.info("WGames API server started successfully", "Main");
        } catch (error) {
            loggerService.error("Fatal error during server startup", error, "Main");
            process.exit(1);
        }
    }

    public logSystemInformation(): void {
        loggerService.info("========================================", "System");
        loggerService.info(`Hostname: ${os.hostname()}`, "System");
        loggerService.info(`Operating System: ${os.platform()} ${os.release()}`, "System");
        loggerService.info(`Architecture: ${os.arch()}`, "System");
        loggerService.info(`CPU Cores: ${os.cpus().length}`, "System");
        loggerService.info(`Node.js Version: ${process.version}`, "System");
        loggerService.info(`PID: ${process.pid}`, "System");
        loggerService.info(`Memory Usage: ${(process.memoryUsage().rss / 1024 / 1024).toFixed(2)} MB`, "System");
        loggerService.info("========================================", "System");
    }

    // Inner Work

    private _registerProcessHandlers ({ onShutdownSignal, onFatalError }: ProcessHandlersOptions): void {
        loggerService.info("Registering process handlers...", "Process");

        process.on("SIGTERM", () => {
            void onShutdownSignal("SIGTERM");
        });

        process.on("SIGINT", () => {
            void onShutdownSignal("SIGINT");
        });

        process.on("uncaughtException", error => {
            loggerService.error("Uncaught Exception", error, "Process");
            void onFatalError(error);
        });

        process.on("unhandledRejection", reason => {
            loggerService.error("Unhandled Rejection", reason, "Process");
            void onFatalError(reason);
        });
    }

    private async _shutdown(reason: string, error?: unknown): Promise<void> {
        if (this._isShuttingDown) {
            loggerService.warn(`Shutdown already in progress (${reason}).`, "Main");
            return;
        }

        this._isShuttingDown = true;
        loggerService.warn(`Graceful shutdown started: ${reason}`, "Main");

        if (error) {
            loggerService.error("Shutdown triggered by error", error, "Main");
        }

        const killTimer = setTimeout(() => {
            loggerService.error("Shutdown timed out — forcing exit.", undefined, "Main");
            process.exit(1);
        }, SHUTDOWN_TIMEOUT_MS);

        killTimer.unref();

        try {
            await metricsService.flushSnapshot();

            await apiService.stop();
            runtimeService.cancelPeriodicRetry("api");

            await databaseService.stop();
            runtimeService.cancelPeriodicRetry("database");

            await heartbeatService.clearAllTasks();
        } catch (stopError) {
            loggerService.error("Error during shutdown sequence.", stopError, "Main");
        } finally {
            clearTimeout(killTimer);
        }

        loggerService.info(`Graceful shutdown completed. Uptime: ${metricsService.appUptimeSeconds}s`, "Main");
    }

    // Instance

    private static _instance: WGamesServer;

    public static getInstance(): WGamesServer {
        if (!WGamesServer._instance) {
            WGamesServer._instance = new WGamesServer();
        }
        
        return WGamesServer._instance;
    }
}

export const wGamesServer = WGamesServer.getInstance();