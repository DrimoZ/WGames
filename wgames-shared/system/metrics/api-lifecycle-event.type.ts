export type ApiLifecycleEvent = {
    event: "start" | "stop" | "restart_attempt" | "restart_success" | "restart_failure";
    timestamp: string;
    targetId?: string;
    uptimeBeforeMs?: number;
};