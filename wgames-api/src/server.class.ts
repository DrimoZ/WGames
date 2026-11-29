import os from "os";
import { setTimeout as delay } from "timers/promises";
import { environmentConfigService } from "./system/config/environment.config.service";
import { loggerService } from "./system/logger/logger.service";
import { heartbeatService } from "./system/heartbeat/heartbeat.service";
import { databaseService } from "./system/database/database.service";
import { apiService } from "./api/api.service";

const SHUTDOWN_TIMEOUT_MS = 10_000;

// PostgreSQL may still be starting next to the API: about 2.5 minutes of retries, then the process exits.
const DATABASE_ATTEMPTS = 5;
const DATABASE_FIRST_DELAY_MS = 5_000;

class WGamesServer {
    private _hasStarted = false;
    private _isShuttingDown = false;

    /**
     * Validates the environment, then starts the database and the API. Call it once at startup.
     * Exits the process when they cannot start: the host restarts it.
     */
    public async start(): Promise<void> {
        if (this._hasStarted) {
            loggerService.warn("WGamesServer has already been started. Ignoring duplicate start call.", "Main");
            return;
        }

        try {
            environmentConfigService.ensureHasValidConfiguration();
            this._logSystemInformation();
            this._registerProcessHandlers();

            await this._startDatabase();
            await apiService.start();

            this._hasStarted = true;
            loggerService.info("WGames API server started successfully", "Main");
        } catch (error) {
            loggerService.error("Fatal error during server startup", error, "Main");
            process.exit(1);
        }
    }

    private async _startDatabase(): Promise<void> {
        for (let attempt = 1; ; attempt++) {
            try {
                await databaseService.start();
                return;
            } catch (error) {
                if (attempt >= DATABASE_ATTEMPTS) throw error;
                const wait = DATABASE_FIRST_DELAY_MS * 2 ** (attempt - 1);
                loggerService.warn(`Database not ready (attempt ${attempt}/${DATABASE_ATTEMPTS}), retrying in ${wait / 1000}s.`, "Main");
                await delay(wait);
            }
        }
    }

    private _logSystemInformation(): void {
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

    private _registerProcessHandlers(): void {
        const stop = async (reason: string, code: number, error?: unknown) => {
            await this._shutdown(reason, error);
            process.exit(code);
        };

        process.on("SIGTERM", () => void stop("Received SIGTERM", 0));
        process.on("SIGINT", () => void stop("Received SIGINT", 0));

        process.on("uncaughtException", error => {
            loggerService.error("Uncaught Exception", error, "Process");
            void stop("Fatal runtime error", 1, error);
        });

        process.on("unhandledRejection", reason => {
            loggerService.error("Unhandled Rejection", reason, "Process");
            void stop("Fatal runtime error", 1, reason);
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
            await apiService.stop();
            await databaseService.stop();
            heartbeatService.clearAllTasks();
        } catch (stopError) {
            loggerService.error("Error during shutdown sequence.", stopError, "Main");
        } finally {
            clearTimeout(killTimer);
        }

        loggerService.info(`Graceful shutdown completed. Uptime: ${Math.round(process.uptime())}s`, "Main");
    }
}

export const wGamesServer = new WGamesServer();
