export type MonitorState = "up" | "down" | "pending" | "maintenance";

/** One thing the uptime monitor checks, as the status page shows it. */
export type StatusMonitorDto = {
    name: string;
    state: MonitorState;
    /** Share of the last 24 hours the check passed, 0 to 100. null when there is no data yet. */
    uptime: number | null;
};

export type StatusDto = {
    monitors: StatusMonitorDto[];
    checkedAt: string;
};
