export type IntervalUnit = "millisecond" | "second" | "minute" | "hour" | "day" | "week" | "month";

export type TaskType = "timeout" | "interval";

export type HeartbeatTask = {
    handle: ReturnType<typeof setTimeout> | ReturnType<typeof setInterval>;
    type: TaskType;
    recurring?: boolean;
    label?: string;
}