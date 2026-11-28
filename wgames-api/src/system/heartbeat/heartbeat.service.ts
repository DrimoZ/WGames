import { HeartbeatTask, IntervalUnit } from "@wgames/shared";
import { loggerService } from "../logger/logger.service";

class HeartbeatService {

    private _taskMap: Map<number, HeartbeatTask> = new Map();
    private _currentTaskId = 0;

    protected constructor() {
        loggerService.info("[HeartbeatService] Initialized.", "HEARTBEAT");
    }

    public addTimeout(callback: () => void, delayMs: number, label?: string): number {
        const id = this._nextId();

        const handle = setTimeout(() => {
            this._runSafe(callback, label);
            this._taskMap.delete(id);
        }, delayMs);

        this._taskMap.set(id, { handle, type: "timeout", label });
        return id;
    }

    public addInterval(callback: () => void, intervalMs: number, label?: string): number {
        const id = this._nextId();
        const handle = setInterval(() => this._runSafe(callback, label), intervalMs);

        this._taskMap.set(id, { handle, type: "interval", label });
        return id;
    }

    /**
     * Runs immediately when the target time is already past.
     */
    public scheduleAt(callback: () => void, targetTime: Date | number, label?: string): number | null {
        const targetMs = targetTime instanceof Date ? targetTime.getTime() : targetTime;
        const delay = targetMs - Date.now();

        if (delay <= 0) {
            this._runSafe(callback, label);
            return null;
        }

        return this.addTimeout(callback, delay, label);
    }

    /**
     * Recurring task aligned on calendar boundaries (minute, hour, day...).
     * Unlike setInterval, it does not drift over time.
     */
    public addRecurringTask(callback: () => void, amount: number, unit: IntervalUnit, startTime: Date | number = new Date(), label?: string): number {
        const id = this._nextId();
        let baseTime = new Date(startTime);

        const scheduleNext = () => {
            const now = new Date();
            let next = new Date(baseTime);

            while (next <= now) {
                next = this._addInterval(next, amount, unit);
            }

            const delay = next.getTime() - now.getTime();

            const handle = setTimeout(() => {
                this._runSafe(callback, label);
                baseTime = next;
                scheduleNext();
            }, delay);

            this._taskMap.set(id, { handle, type: "timeout", recurring: true, label });
        };

        scheduleNext();
        return id;
    }

    public removeTask(id: number): void {
        const entry = this._taskMap.get(id);
        if (!entry) return;

        if (entry.type === "timeout") {
            clearTimeout(entry.handle as ReturnType<typeof setTimeout>);
        } else {
            clearInterval(entry.handle as ReturnType<typeof setInterval>);
        }

        this._taskMap.delete(id);
        loggerService.info(`[HeartbeatService] Task removed — id=${id} label=${entry.label ?? "—"}`, "HEARTBEAT");
    }

    public clearAllTasks(): Promise<void> {
        const promises: Promise<void>[] = [];

        for (const { handle, type } of this._taskMap.values()) {
            if (type === "timeout") clearTimeout(handle as ReturnType<typeof setTimeout>);
            else clearInterval(handle as ReturnType<typeof setInterval>);

            promises.push(Promise.resolve());
        }

        this._taskMap.clear();
        loggerService.info("[HeartbeatService] All tasks cleared.", "HEARTBEAT");
        return Promise.all(promises).then(() => undefined);
    }

    

    private _runSafe(callback: () => void, label?: string): void {
        const log = (error: unknown): void => loggerService.error(
            `[HeartbeatService] Task threw an error — label=${label ?? "—"}`,
            error,
            "HEARTBEAT",
        );

        // A rejected async task would otherwise reach the unhandledRejection handler and exit.
        try {
            const result: unknown = callback();
            if (result instanceof Promise) result.catch(log);
        } catch (error) {
            log(error);
        }
    }

    private _nextId(): number {
        return ++this._currentTaskId;
    }

    private _addInterval(date: Date, amount: number, unit: IntervalUnit): Date {
        const next = new Date(date);

        switch (unit) {
            case "millisecond": next.setMilliseconds(next.getMilliseconds() + amount); break;
            case "second":      next.setSeconds(next.getSeconds() + amount); break;
            case "minute":      next.setMinutes(next.getMinutes() + amount); break;
            case "hour":        next.setHours(next.getHours() + amount); break;
            case "day":         next.setDate(next.getDate() + amount); break;
            case "week":        next.setDate(next.getDate() + amount * 7); break;
            case "month":       next.setMonth(next.getMonth() + amount); break;
            default:
                throw new Error(`[HeartbeatService] Unsupported interval unit: ${unit}`);
        }

        return next;
    }

    private static _instance: HeartbeatService;

    public static getInstance(): HeartbeatService {
        if (!HeartbeatService._instance) {
            HeartbeatService._instance = new HeartbeatService();
        }
        return HeartbeatService._instance;
    }

    public get taskCount(): number {
        return this._taskMap.size;
    }
}

export const heartbeatService = HeartbeatService.getInstance();