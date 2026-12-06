import type { MonitorState, StatusDto, StatusMonitorDto } from "@wgames/shared";
import { AppError } from "@wgames/shared";
import { loggerService } from "../../system/logger/logger.service";
import { uptimeSlug, uptimeUrl } from "../../system/config/config";

const TIMEOUT_MS = 3_000;
/** Everyone looking at the page shares one answer: Kuma is asked twice a minute at most. */
const CACHE_MS = 30_000;
/** Kuma keeps up to 100 checks: the strip shows the latest ones. */
const HISTORY = 60;

// What Kuma calls a heartbeat status.
const STATES: Record<number, MonitorState> = { 0: "down", 1: "up", 2: "pending", 3: "maintenance" };

type KumaPage = { publicGroupList?: { monitorList?: { id: number; name: string }[] }[] };
type KumaHeartbeat = { status: number; time?: string };
type KumaHeartbeats = {
    heartbeatList?: Record<string, KumaHeartbeat[]>;
    uptimeList?: Record<string, number>;
};

let cached: { at: number; status: StatusDto } | undefined;

class StatusService {
    public async get(): Promise<StatusDto> {
        if (!uptimeUrl) throw AppError.unavailable("No status page is set up.", "STATUS_UNAVAILABLE");
        if (cached && Date.now() - cached.at < CACHE_MS) return cached.status;

        try {
            const base = `${uptimeUrl}/api/status-page`;
            const [page, beats] = await Promise.all([
                getJson<KumaPage>(`${base}/${encodeURIComponent(uptimeSlug)}`),
                getJson<KumaHeartbeats>(`${base}/heartbeat/${encodeURIComponent(uptimeSlug)}`),
            ]);
            const status = { monitors: monitorsOf(page, beats), checkedAt: new Date().toISOString() };
            cached = { at: Date.now(), status };
            return status;
        } catch (error) {
            loggerService.warn(`[Status] Uptime Kuma did not answer: ${error instanceof Error ? `${error.message} ${String((error.cause as Error | undefined)?.message ?? "")}` : error}`, "Status");
            throw AppError.unavailable("The status page is not answering.", "STATUS_UNAVAILABLE");
        }
    }
}

export const statusService = new StatusService();

function monitorsOf(page: KumaPage, beats: KumaHeartbeats): StatusMonitorDto[] {
    return (page.publicGroupList ?? [])
        .flatMap((group) => group.monitorList ?? [])
        .map(({ id, name }) => {
            const checks = beats.heartbeatList?.[String(id)] ?? [];
            // The newest check is the last one.
            const last = checks.at(-1);
            const uptime = beats.uptimeList?.[`${id}_24`];
            return {
                name: String(name),
                state: (last && STATES[last.status]) || "pending",
                uptime: typeof uptime === "number" ? Math.round(uptime * 10_000) / 100 : null,
                history: checks.slice(-HISTORY).map((check) => STATES[check.status] ?? "pending"),
                lastCheck: isoTime(last?.time),
            };
        });
}

// Kuma writes its times in UTC as "2026-12-06 17:41:32.581".
function isoTime(time: string | undefined): string | null {
    const date = time ? new Date(`${time.replace(" ", "T")}Z`) : null;
    return date && !Number.isNaN(date.getTime()) ? date.toISOString() : null;
}

async function getJson<T>(url: string): Promise<T> {
    const response = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS), redirect: "error" });
    if (!response.ok) throw new Error(`Status ${response.status}`);
    return (await response.json()) as T;
}
