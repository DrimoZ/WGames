import { MetricsSnapshot } from "./metrics-snapshot.type.js";

export type MetricsConfig = {
    /**
     * Interval between automatic snapshots.
     * @default 3_600_000 (1 heure)
     */
    snapshotIntervalMs: number;

    /**
     * Maximum count of snapshots kept in memory.
     * @default 24 (= 24h à 1/heure)
     */
    maxSnapshotsInMemory: number;

    /**
     * Maximum count of lifecycle events kept in memory.
     * @default 200
     */
    maxLifecycleEvents: number;

    /**
     * Callback invoked after each snapshot is captured, with the new snapshot as argument.
     * Can be used to persist snapshots externally (e.g. database, file, monitoring service) or to trigger alerts based on snapshot data.
     */
    onSnapshot?: (snapshot: MetricsSnapshot) => void | Promise<void>;
}