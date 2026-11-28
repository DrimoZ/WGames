import { TimerEntry, TimerResult } from "./timer.type.js";

class TimerService {

    // Properties

    private _timers: Map<string, TimerEntry> = new Map();
    private _labelIndex: Map<string, string> = new Map();

    // Life Cycle

    protected constructor() {}

    // Interface

    /**
     * Starts a new timer.
     * - If no label is provided, a unique ID is auto-generated (suited for concurrent operations).
     * - If a label is provided and a timer with that label already exists, it is overwritten.
     * Always returns the timer ID — use it as the handle for end(), peek(), and cancel().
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

    /**
     * Ends a timer by its ID and returns the result.
     * Returns undefined if the ID is unknown.
     */
    public end(id: string): TimerResult | undefined {
        const entry = this._timers.get(id);

        if (entry === undefined) {
            return undefined;
        }

        return this._resolve(entry);
    }

    /**
     * Ends a timer by its label and returns the result.
     * Returns undefined if no timer with that label is running.
     */
    public endByLabel(label: string): TimerResult | undefined {
        const id = this._labelIndex.get(label);

        if (id === undefined) {
            return undefined;
        }

        return this.end(id);
    }

    /**
     * Reads the elapsed time for a running timer by ID, without stopping it.
     * Returns undefined if the ID is unknown.
     */
    public peek(id: string): TimerResult | undefined {
        const entry = this._timers.get(id);

        if (entry === undefined) {
            return undefined;
        }

        return this._buildResult(entry, performance.now() - entry.startedAt);
    }

    /**
     * Reads the elapsed time for a running timer by label, without stopping it.
     * Returns undefined if no timer with that label is running.
     */
    public peekByLabel(label: string): TimerResult | undefined {
        const id = this._labelIndex.get(label);

        if (id === undefined) {
            return undefined;
        }

        return this.peek(id);
    }

    /**
     * Cancels a running timer by ID without returning a result.
     */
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

    /**
     * Cancels a running timer by label without returning a result.
     */
    public cancelByLabel(label: string): void {
        const id = this._labelIndex.get(label);

        if (id === undefined) {
            return;
        }

        this.cancel(id);
    }

    /**
     * Returns true if a timer with the given ID is currently running.
     */
    public isRunning(id: string): boolean {
        return this._timers.has(id);
    }

    /**
     * Returns true if a timer with the given label is currently running.
     */
    public isRunningByLabel(label: string): boolean {
        return this._labelIndex.has(label);
    }

    /**
     * Returns the number of timers currently running.
     */
    public get activeCount(): number {
        return this._timers.size;
    }

    // Inner Work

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

    // Instance

    private static _instance: TimerService;

    public static getInstance(): TimerService {
        if (!TimerService._instance) {
            TimerService._instance = new TimerService();
        }

        return TimerService._instance;
    }
}

export const timerService = TimerService.getInstance();