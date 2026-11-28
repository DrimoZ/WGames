import { TimerEntry, TimerResult } from "./timer.type.js";

class TimerService {

    private _timers: Map<string, TimerEntry> = new Map();
    private _labelIndex: Map<string, string> = new Map();

    protected constructor() {}

    /**
     * Starting a label that is already running replaces the previous timer.
     * @returns the timer id, the handle for end(), peek() and cancel().
     */
    public start(label?: string): string {
        const id = this._generateId();
        const entry: TimerEntry = {
            id,
            label,
            startedAt: performance.now(),
        };

        if (label !== undefined) {
            const existingId = this._labelIndex.get(label);
            if (existingId !== undefined) {
                this._timers.delete(existingId);
            }
            this._labelIndex.set(label, id);
        }

        this._timers.set(id, entry);

        return id;
    }

    /** @returns undefined if the id is unknown. */
    public end(id: string): TimerResult | undefined {
        const entry = this._timers.get(id);

        if (entry === undefined) {
            return undefined;
        }

        return this._resolve(entry);
    }

    /** @returns undefined if no timer with that label is running. */
    public endByLabel(label: string): TimerResult | undefined {
        const id = this._labelIndex.get(label);

        if (id === undefined) {
            return undefined;
        }

        return this.end(id);
    }

    /** Elapsed time without stopping the timer. @returns undefined if the id is unknown. */
    public peek(id: string): TimerResult | undefined {
        const entry = this._timers.get(id);

        if (entry === undefined) {
            return undefined;
        }

        return this._buildResult(entry, performance.now() - entry.startedAt);
    }

    /** Elapsed time without stopping the timer. @returns undefined if no timer with that label is running. */
    public peekByLabel(label: string): TimerResult | undefined {
        const id = this._labelIndex.get(label);

        if (id === undefined) {
            return undefined;
        }

        return this.peek(id);
    }

    public cancel(id: string): void {
        const entry = this._timers.get(id);

        if (entry === undefined) {
            return;
        }

        if (entry.label !== undefined) {
            this._labelIndex.delete(entry.label);
        }

        this._timers.delete(id);
    }

    public cancelByLabel(label: string): void {
        const id = this._labelIndex.get(label);

        if (id === undefined) {
            return;
        }

        this.cancel(id);
    }

    public isRunning(id: string): boolean {
        return this._timers.has(id);
    }

    public isRunningByLabel(label: string): boolean {
        return this._labelIndex.has(label);
    }

    public get activeCount(): number {
        return this._timers.size;
    }

    private _resolve(entry: TimerEntry): TimerResult {
        const elapsedMs = performance.now() - entry.startedAt;

        this._timers.delete(entry.id);

        if (entry.label !== undefined) {
            this._labelIndex.delete(entry.label);
        }

        return this._buildResult(entry, elapsedMs);
    }

    private _buildResult(entry: TimerEntry, elapsedMs: number): TimerResult {
        return {
            id: entry.id,
            label: entry.label,
            elapsedMs,
            formatted: this._format(elapsedMs),
        };
    }

    private _format(ms: number): string {
        if (ms >= 1_000) {
            return `${(ms / 1_000).toFixed(3)}s`;
        }
        return `${ms.toFixed(2)}ms`;
    }

    private _generateId(): string {
        return crypto.randomUUID();
    }

    private static _instance: TimerService;

    public static getInstance(): TimerService {
        if (!TimerService._instance) {
            TimerService._instance = new TimerService();
        }

        return TimerService._instance;
    }
}

export const timerService = TimerService.getInstance();