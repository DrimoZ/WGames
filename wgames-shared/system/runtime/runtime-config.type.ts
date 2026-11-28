export type RuntimeServiceConfiguration = {
    /**
     * Unique identifier for the runtime target, used in logging and metrics.
     * @example "api", "websocket", "worker"
     */
    targetId: string;

    /**
     * Maximum number of restart attempts before giving up and shutting down.
     * @default 3
     */
    maxRestartAttempts?: number;

    /**
     * Delay between each restart attempt, in ms.
     * @default 2000
     */
    restartDelayMs?: number;

    /**
     * Optional growth factor for the restart delay, allowing exponential backoff.
     * @default 1 (no growth)
     * @example 2 (double the delay after each attempt)
     * @example 1.5 (increase the delay by 50% after each attempt)
     */
    restartDelayGrowthFactor?: number;

    /**
     * Optional interval in ms for periodic retry attempts, allowing the runtime target to be restarted at regular intervals.
     * If specified, the runtime target will be restarted every `periodicRetry` milliseconds, regardless of its current state.
     * This is useful for targets that need to be refreshed or restarted periodically.
     * @default undefined (no periodic retry)
     * @example 60000 (retry every 60 seconds)
     * @example 300000 (retry every 5 minutes)
     */
    periodicRetry?: number
}