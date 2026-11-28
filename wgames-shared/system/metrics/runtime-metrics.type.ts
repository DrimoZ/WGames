export type RuntimeTargetId = string;

export type RuntimeTargetState = {
    startedAtMs: number | null;
    attempts: number;
    successes: number;
    failures: number;
}

export type RuntimeMetrics = {
    targetId: RuntimeTargetId;
    startedAt: string | null;
    uptimeSeconds: number | null;
    restarts: {
        attempts: number;
        successes: number;
        failures: number;
    };
}