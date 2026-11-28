import * as process from "process";
import { ApiLifecycleEvent, MetricsSnapshot, MemorySnapshot, MetricsConfig, RuntimeTargetId, RuntimeTargetState, RuntimeMetrics } from "@wgames/shared";
import { loggerService } from "../logger/logger.service";
import { heartbeatService } from "../heartbeat/heartbeat.service";

const DEFAULT_CONFIG: MetricsConfig = {
    snapshotIntervalMs: 3_600_000,
    maxSnapshotsInMemory: 24,
    maxLifecycleEvents: 200,
    onSnapshot: undefined,
};

class MetricsService {

    // Properties

    private _config: MetricsConfig = DEFAULT_CONFIG;

    private readonly _appStartedAtMs: number;

    private _targets: Map<RuntimeTargetId, RuntimeTargetState> = new Map();
    private _lifecycleHistory: ApiLifecycleEvent[] = [];
    private _snapshotHistory: MetricsSnapshot[] = [];
    private _heartbeatTaskId: number | null = null;

    // Life Cycle

    protected constructor() {
        this._appStartedAtMs = Date.now();
    }

    // Interface — Setup

    /**
     * Configures the service and starts periodic snapshots.
     * Should be called once at startup, after env config is loaded.
     * 
     * @example
     * metricsService.configure({
     *   snapshotIntervalMs: 3_600_000,
     *   onSnapshot: async (snapshot) => await db.metrics.insert(snapshot),
     * });
     */
    public configure(config: Partial<MetricsConfig> = {}): void {
        this._config = { ...DEFAULT_CONFIG, ...config };
        this._restartPeriodicSnapshot();

        loggerService.info(
            `[MetricsService] Configured — interval=${this._config.snapshotIntervalMs}ms | maxSnapshots=${this._config.maxSnapshotsInMemory}`,
            "METRICS",
        );
    }

    // Interface — Target Lifecycle

    /**
     * Registers a runtime target to be tracked.
     * Must be called before any other target-related methods.
     *
     * @example
     * metricsService.registerTarget("api");
     * metricsService.registerTarget("websocket");
     */
    public registerTarget(targetId: RuntimeTargetId): void {
        if (this._targets.has(targetId)) return;

        this._targets.set(targetId, {
            startedAtMs: null,
            attempts: 0,
            successes: 0,
            failures: 0,
        });

        loggerService.info(`[MetricsService] Target registered — "${targetId}"`, "METRICS");
    }

    public markTargetStarted(targetId: RuntimeTargetId): void {
        const now = Date.now();
        const target = this._requireTarget(targetId);
        const uptimeBefore = target.startedAtMs !== null ? now - target.startedAtMs : undefined;

        target.startedAtMs = now;
        this._pushLifecycleEvent("start", now, uptimeBefore, targetId);
    }

    public markTargetStopped(targetId: RuntimeTargetId): void {
        const target = this._requireTarget(targetId);
        const uptimeBefore = target.startedAtMs ? Date.now() - target.startedAtMs : undefined;

        this._pushLifecycleEvent("stop", Date.now(), uptimeBefore, targetId);
        target.startedAtMs = null;
    }

    public incrementTargetRestartAttempt(targetId: RuntimeTargetId): void {
        this._requireTarget(targetId).attempts += 1;
        this._pushLifecycleEvent("restart_attempt", Date.now(), undefined, targetId);
    }

    public incrementTargetRestartSuccess(targetId: RuntimeTargetId): void {
        this._requireTarget(targetId).successes += 1;
        this._pushLifecycleEvent("restart_success", Date.now(), undefined, targetId);
    }

    public incrementTargetRestartFailure(targetId: RuntimeTargetId): void {
        this._requireTarget(targetId).failures += 1;
        this._pushLifecycleEvent("restart_failure", Date.now(), undefined, targetId);
    }

    /**
     * Returns metrics for a specific registered target.
     * Returns null if the target is not registered.
     */
    public getTargetMetrics(targetId: RuntimeTargetId): RuntimeMetrics | null {
        const target = this._targets.get(targetId);
        if (!target) return null;

        const now = Date.now();
        return {
            targetId,
            startedAt: target.startedAtMs ? new Date(target.startedAtMs).toISOString() : null,
            uptimeSeconds: target.startedAtMs ? this._elapsedSeconds(target.startedAtMs, now) : null,
            restarts: {
                attempts: target.attempts,
                successes: target.successes,
                failures: target.failures,
            },
        };
    }

    // Interface — Snapshots

    /**
     * Returns an instant snapshot of all current metrics.
     */
    public getSnapshot(): MetricsSnapshot {
        const now = Date.now();

        return {
            capturedAt: new Date(now).toISOString(),
            app: {
                startedAt: new Date(this._appStartedAtMs).toISOString(),
                uptimeSeconds: this._elapsedSeconds(this._appStartedAtMs, now),
            },
            targets: Object.fromEntries(
                [...this._targets.keys()].map(id => [id, this.getTargetMetrics(id)])
            ),
            memory: this._captureMemory(),
            lifecycle: [...this._lifecycleHistory],
        };
    }

    /**
     * Returns the history of captured snapshots, ordered from oldest to newest.
     * @param limit Nombre de snapshots à retourner (défaut: tous).
     */
    public getSnapshotHistory(limit?: number): MetricsSnapshot[] {
        return limit ? this._snapshotHistory.slice(-limit) : [...this._snapshotHistory];
    }

    /**
     * Forcefully captures and emits a snapshot immediately, regardless of the configured interval.
     */
    public async flushSnapshot(): Promise<void> {
        await this._captureAndEmitSnapshot();
    }

    // Inner Work

    private async _captureAndEmitSnapshot(): Promise<void> {
        const snapshot = this.getSnapshot();

        this._snapshotHistory.push(snapshot);
        if (this._snapshotHistory.length > this._config.maxSnapshotsInMemory) {
            this._snapshotHistory.shift();
        }

        const targetsSummary = [...this._targets.keys()]
            .map(id => {
                const m = this.getTargetMetrics(id);
                return `${id}=${m?.uptimeSeconds !== null ? m?.uptimeSeconds + "s" : "down"}`;
            })
            .join(" | ");

        loggerService.info(
            `[MetricsService] Snapshot — uptime=${snapshot.app.uptimeSeconds}s | heap=${snapshot.memory.heapUsedMb}MB | ${targetsSummary}`,
            "METRICS",
        );

        if (this._config.onSnapshot) {
            try {
                await this._config.onSnapshot(snapshot);
            } catch (error) {
                loggerService.error(
                    `[MetricsService] onSnapshot callback failed: ${String(error)}`,
                    "METRICS",
                );
            }
        }
    }

    private _restartPeriodicSnapshot(): void {
        if (this._heartbeatTaskId !== null) {
            heartbeatService.removeTask(this._heartbeatTaskId);
        }

        this._heartbeatTaskId = heartbeatService.addInterval(
            () => void this._captureAndEmitSnapshot(),
            this._config.snapshotIntervalMs,
            "metrics-periodic-snapshot",
        );
    }

    private _pushLifecycleEvent(
        event: ApiLifecycleEvent["event"],
        nowMs: number,
        uptimeBeforeMs?: number,
        targetId?: RuntimeTargetId,
    ): void {
        this._lifecycleHistory.push({
            event,
            timestamp: new Date(nowMs).toISOString(),
            ...(targetId !== undefined ? { targetId } : {}),
            ...(uptimeBeforeMs !== undefined ? { uptimeBeforeMs } : {}),
        });

        if (this._lifecycleHistory.length > this._config.maxLifecycleEvents) {
            this._lifecycleHistory.shift();
        }
    }

    private _captureMemory(): MemorySnapshot {
        const mem = process.memoryUsage();
        const toMb = (bytes: number) => Math.round((bytes / 1024 / 1024) * 10) / 10;

        return {
            heapUsedMb: toMb(mem.heapUsed),
            heapTotalMb: toMb(mem.heapTotal),
            rssMb: toMb(mem.rss),
            externalMb: toMb(mem.external),
        };
    }

    private _elapsedSeconds(fromMs: number, nowMs = Date.now()): number {
        return Math.floor((nowMs - fromMs) / 1000);
    }

    private _requireTarget(targetId: RuntimeTargetId): RuntimeTargetState {
        const target = this._targets.get(targetId);
        if (!target) {
            throw new Error(`[MetricsService] Unknown target: "${targetId}". Call registerTarget() first.`);
        }
        return target;
    }

    // Instance

    private static _instance: MetricsService;

    public static getInstance(): MetricsService {
        if (!MetricsService._instance) {
            MetricsService._instance = new MetricsService();
        }
        return MetricsService._instance;
    }

    // Getters

    public get appUptimeSeconds(): number {
        return this._elapsedSeconds(this._appStartedAtMs);
    }
}

export const metricsService = MetricsService.getInstance();