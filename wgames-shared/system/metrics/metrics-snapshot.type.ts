import { ApiLifecycleEvent } from "./api-lifecycle-event.type.js";
import { MemorySnapshot } from "./memory-snapshot.type.js";
import { RuntimeTargetId, RuntimeMetrics } from "./runtime-metrics.type.js";

export type MetricsSnapshot = {
    capturedAt: string;
    app: {
        startedAt: string;
        uptimeSeconds: number;
    };
    targets: Record<RuntimeTargetId, RuntimeMetrics | null>;
    memory: MemorySnapshot;
    lifecycle: ApiLifecycleEvent[];
}