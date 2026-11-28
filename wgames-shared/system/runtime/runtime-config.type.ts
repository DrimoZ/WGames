export type RuntimeServiceConfiguration = {
    /** Used in logs and metrics, e.g. "api" or "database". */
    targetId: string;

    /** @default 3 */
    maxRestartAttempts?: number;

    /** @default 2000 */
    restartDelayMs?: number;

    /**
     * Multiplies the delay after each failed attempt, 2 doubles it.
     * @default 1
     */
    restartDelayGrowthFactor?: number;

    /**
     * Once the restart attempts are used up, keep retrying at this interval (ms) until the target starts.
     * No periodic retry when omitted.
     */
    periodicRetry?: number
}