import { RuntimeServiceConfiguration, RuntimeTarget } from "@wgames/shared";
import { loggerService } from "../logger/logger.service";
import { metricsService } from "../metrics/metrics.service";
import { heartbeatService } from "../heartbeat/heartbeat.service";

const DEFAULT_MAX_RESTART_ATTEMPTS = 3;
const DEFAULT_RESTART_DELAY_MS = 2_000;
const DEFAULT_RESTART_DELAY_GROWTH_FACTOR = 1;

class RuntimeService {

    // Properties

    /**
     * Map to track periodic retry tasks for each runtime target, allowing for controlled restart attempts and delays.
     */
    private _periodicRetryTaskIds: Map<string, number> = new Map();

    // Life Cycle

    protected constructor() {}

    // Interface

    /**
     * Starts the given runtime target with automatic recovery and shutdown logic.
     *
     * @example
     * await runtimeService.startWithRecovery(apiServer, { targetId: "api" });
     * await runtimeService.startWithRecovery(wsServer, { targetId: "websocket", maxRestartAttempts: 5 });
     */
    public async startWithRecovery(target: RuntimeTarget, config: RuntimeServiceConfiguration): Promise<void> {
        const resolvedConfig = this._resolveConfig(config);
        const { targetId } = resolvedConfig;

        metricsService.registerTarget(targetId);

        try {
            await target.start();
            metricsService.markTargetStarted(targetId);
            loggerService.info(`[${targetId.toUpperCase()}] Runtime started.`, "Runtime");
        } catch (error) {
            loggerService.error(`[${targetId.toUpperCase()}] Initial startup failed.`, error, "Runtime");
            await this._recoverOrDegrade(target, resolvedConfig, error);
        }
    }

    public cancelPeriodicRetry(targetId: string): void {
        const taskId = this._periodicRetryTaskIds.get(targetId);
        if (taskId !== undefined) {
            heartbeatService.removeTask(taskId);
            this._periodicRetryTaskIds.delete(targetId);
            loggerService.info(`[${targetId.toUpperCase()}] Periodic retry cancelled.`, "Runtime");
        }
    }

    // Inner Work

    private _resolveConfig( config: RuntimeServiceConfiguration): Required<Omit<RuntimeServiceConfiguration, "periodicRetry">> & Pick<RuntimeServiceConfiguration, "periodicRetry"> {
        return {
            targetId: config.targetId,
            maxRestartAttempts: config.maxRestartAttempts ?? DEFAULT_MAX_RESTART_ATTEMPTS,
            restartDelayMs: config.restartDelayMs ?? DEFAULT_RESTART_DELAY_MS,
            restartDelayGrowthFactor: config.restartDelayGrowthFactor ?? DEFAULT_RESTART_DELAY_GROWTH_FACTOR,
            periodicRetry: config.periodicRetry ?? undefined,
        };
    }

    /**
     * Attempts to recover a runtime target after a failure, using the provided configuration for restart attempts and delays.
     * If all attempts fail, the target is marked as degraded and periodic retries may be scheduled if configured.
     */
    private async _recoverOrDegrade(target: RuntimeTarget, config: Required<Omit<RuntimeServiceConfiguration, "periodicRetry">> & Pick<RuntimeServiceConfiguration, "periodicRetry">, rootError: unknown): Promise<void> {
        const { targetId, maxRestartAttempts, restartDelayMs, restartDelayGrowthFactor } = config;

        for (let attempt = 1; attempt <= maxRestartAttempts; attempt++) {
            metricsService.incrementTargetRestartAttempt(targetId);

            const currentDelay = restartDelayMs * Math.pow(restartDelayGrowthFactor, attempt - 1);
            loggerService.warn(`[${targetId.toUpperCase()}] Restart attempt ${attempt}/${maxRestartAttempts} in ${currentDelay}ms.`,"Runtime",);
            await this._delay(targetId, (currentDelay * (0.8 + Math.random() * 0.4)));

            try {
                await target.start();
                metricsService.markTargetStarted(targetId);
                metricsService.incrementTargetRestartSuccess(targetId);
                loggerService.info(`[${targetId.toUpperCase()}] Restart attempt ${attempt} succeeded.`, "Runtime");
                return;
            } catch (error) {
                metricsService.incrementTargetRestartFailure(targetId);
                loggerService.error(`[${targetId.toUpperCase()}] Restart attempt ${attempt} failed.`, error, "Runtime");
            }
        }

        this._handleExhaustedRetries(target, config, rootError);
    }

    /**
     * Handles the scenario where all restart attempts for a runtime target have been exhausted.
     * Logs the failure, marks the target as stopped in metrics, and optionally schedules periodic retries if configured.
     */
    private _handleExhaustedRetries( target: RuntimeTarget, config: Required<Omit<RuntimeServiceConfiguration, "periodicRetry">> & Pick<RuntimeServiceConfiguration, "periodicRetry">, rootError: unknown): void {
        const { targetId, maxRestartAttempts, periodicRetry } = config;

        loggerService.error(`[${targetId.toUpperCase()}] All ${maxRestartAttempts} restart attempts exhausted. Target is degraded — application continues.`, rootError, "Runtime" );
        metricsService.markTargetStopped(targetId);
        loggerService.error(`[${targetId.toUpperCase()}]  Current Metrics: ${JSON.stringify(metricsService.getTargetMetrics(targetId))}`, undefined, "Runtime");

        if (!periodicRetry) return;
        this._schedulePeriodicRetry(target, config, periodicRetry);
    }

    /**
     * Schedules a periodic retry for the given runtime target using heartbeatService.
     * If the target starts successfully, further retries are canceled and metrics are reset.
     * If the target fails to start, the next retry is scheduled after the specified interval.
     */
    private _schedulePeriodicRetry(target: RuntimeTarget, config: Required<Omit<RuntimeServiceConfiguration, "periodicRetry">> & Pick<RuntimeServiceConfiguration, "periodicRetry">, intervalMs: number): void {
        const { targetId } = config;

        loggerService.info(`[${targetId.toUpperCase()}] Scheduling periodic retry every ${intervalMs}ms.`, "Runtime");

        // Cancel any existing periodic retry task for this target before scheduling a new one
        this.cancelPeriodicRetry(targetId);

        const taskId = heartbeatService.addInterval(async () => {
            loggerService.info(`[${targetId.toUpperCase()}] Periodic retry attempt...`, "Runtime");

            metricsService.incrementTargetRestartAttempt(targetId);

            try {
                await target.start();
                metricsService.markTargetStarted(targetId);
                loggerService.info(`[${targetId.toUpperCase()}] Periodic retry succeeded. Target is back online.`, "Runtime");

                // Cancel further periodic retries
                this.cancelPeriodicRetry(targetId);
            } catch (error) {
                metricsService.incrementTargetRestartFailure(targetId);
                loggerService.error(`[${targetId.toUpperCase()}] Periodic retry failed.`, error, "Runtime");
                loggerService.error(`[${targetId.toUpperCase()}] Current Metrics: ${JSON.stringify(metricsService.getTargetMetrics(targetId))}`, undefined, "Runtime");
                loggerService.info(`[${targetId.toUpperCase()}] Next periodic retry in ${intervalMs}ms.`, "Runtime");
            }
        }, intervalMs, `periodic-retry:${targetId}`);

        this._periodicRetryTaskIds.set(targetId, taskId);
    }

    /**
     * Returns a promise that resolves after the specified delay, using heartbeatService to schedule the delay.
     */
    private _delay(targetId: string, ms: number): Promise<void> {
        return new Promise(resolve => {
            heartbeatService.addTimeout(resolve, ms, `restart-delay:${targetId}`);
        });
    }

    // Instance

    private static _instance: RuntimeService;

    public static getInstance(): RuntimeService {
        if (!RuntimeService._instance) {
            RuntimeService._instance = new RuntimeService();
        }
        return RuntimeService._instance;
    }
}

export const runtimeService = RuntimeService.getInstance();