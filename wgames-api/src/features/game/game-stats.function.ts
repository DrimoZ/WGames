import type { GameSessionStatus, GameStatsDto } from "@wgames/shared";
import type { DailyRankRow } from "./game-row.type";
import { addDays } from "./paris-date.function";

export type FinishedSession = {
    status: Exclude<GameSessionStatus, "playing">;
    score: number | null;
    dateKey: string | null;
};

/** A freeze is earned every this many won days in a row. */
export const FREEZE_EVERY = 7;
export const MAX_FREEZES = 2;

export type DailyStreak = {
    current: number;
    best: number;
    freezes: number;
    frozenDays: string[];
};

/**
 * Builds a player's stats from their finished sessions, oldest first.
 * Daily games keep a streak by day (see dailyStreak), other games count wins in a row.
 *
 * @param today Paris date key.
 */
export function computeStats(sessions: FinishedSession[], maxAttempts: number, today: string): GameStatsDto {
    const distribution = new Array<number>(maxAttempts).fill(0);
    let won = 0;
    let run = 0;
    let bestRun = 0;
    let bestScore: number | null = null;

    for (const session of sessions) {
        if (session.status !== "won") {
            run = 0;
            continue;
        }
        won++;
        if (session.score !== null && (bestScore === null || session.score < bestScore)) bestScore = session.score;
        if (session.score && session.score <= maxAttempts) distribution[session.score - 1]!++;
        bestRun = Math.max(bestRun, ++run);
    }

    const days = sessions.filter((session) => session.dateKey).map((s) => ({ dateKey: s.dateKey!, won: s.status === "won" }));
    const streak = days.length ? dailyStreak(days, today) : { current: run, best: bestRun, freezes: 0, frozenDays: [] };

    return {
        played: sessions.length,
        won,
        currentStreak: streak.current,
        bestStreak: streak.best,
        freezes: streak.freezes,
        frozenDays: streak.frozenDays,
        bestScore,
        distribution,
    };
}

/**
 * Won days in a row, oldest day first. A lost day breaks the streak. A day with no game uses a
 * saved freeze, or breaks the streak when there is none. Today is only missed once it is over.
 */
export function dailyStreak(days: { dateKey: string; won: boolean }[], today: string): DailyStreak {
    let current = 0;
    let best = 0;
    let freezes = 0;
    let frozenDays: string[] = [];
    let lastDay: string | null = null;

    const coverGap = (until: string) => {
        for (let day = addDays(lastDay!, 1); day < until && current > 0; day = addDays(day, 1)) {
            if (freezes === 0) {
                current = 0;
                frozenDays = [];
            } else {
                freezes--;
                frozenDays.push(day);
            }
        }
    };

    for (const { dateKey, won } of days) {
        if (lastDay !== null) coverGap(dateKey);
        lastDay = dateKey;
        if (!won) {
            current = 0;
            frozenDays = [];
            continue;
        }
        current++;
        best = Math.max(best, current);
        if (current % FREEZE_EVERY === 0) freezes = Math.min(MAX_FREEZES, freezes + 1);
    }
    if (lastDay !== null) coverGap(today);

    return { current, best, freezes, frozenDays };
}

/**
 * Ranking by current streak from every player's finished days (grouped by player, oldest day first).
 * Equal streaks share a rank. @returns the first `limit` ranks, plus the given player wherever they are.
 */
export function rankStreaks(
    rows: { user_id: string; display_name: string; date_key: string; status: GameSessionStatus }[],
    today: string,
    limit: number,
    userId: string | null,
): DailyRankRow[] {
    const players = new Map<string, { name: string; days: { dateKey: string; won: boolean }[] }>();
    for (const row of rows) {
        if (!players.has(row.user_id)) players.set(row.user_id, { name: row.display_name, days: [] });
        players.get(row.user_id)!.days.push({ dateKey: row.date_key, won: row.status === "won" });
    }

    const scored = [...players]
        .map(([id, player]) => ({ user_id: id, display_name: player.name, score: dailyStreak(player.days, today).current }))
        .filter((row) => row.score > 0)
        .sort((a, b) => b.score - a.score || a.display_name.localeCompare(b.display_name));

    let rank = 0;
    return scored
        .map((row, i) => {
            if (i === 0 || row.score !== scored[i - 1]!.score) rank = i + 1;
            return { ...row, duration_seconds: 0, rank, players: scored.length };
        })
        .filter((row) => row.rank <= limit || row.user_id === userId);
}
