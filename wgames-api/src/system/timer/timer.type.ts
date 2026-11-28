export type TimerEntry = {
    readonly id: string;
    readonly label: string | undefined;
    readonly startedAt: number;
}

export type TimerResult = {
    readonly id: string;
    readonly label: string | undefined;
    readonly elapsedMs: number;
    readonly formatted: string;
}