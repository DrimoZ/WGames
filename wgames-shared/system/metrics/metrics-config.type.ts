import { MetricsSnapshot } from "./metrics-snapshot.type.js";

export type MetricsConfig = {
    /** @default 3_600_000 (one hour) */
    snapshotIntervalMs: number;

    /** @default 24 */
    maxSnapshotsInMemory: number;

    /** @default 200 */
    maxLifecycleEvents: number;

    /** Called after each snapshot, e.g. to persist it. */
    onSnapshot?: (snapshot: MetricsSnapshot) => void | Promise<void>;
}