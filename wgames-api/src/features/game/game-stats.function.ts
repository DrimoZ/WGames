import type { GameSessionStatus, GameStatsDto } from "@wgames/shared";

export type FinishedSession = {
    status: Exclude<GameSessionStatus, "playing">;
    score: number | null;
    dateKey: string | null;
};

/**
 * Builds a player's stats from their finished sessions, oldest first.
 * A daily streak needs a won game on every calendar day; a lost, given up or missed day breaks it.
 *
 * @param today Paris date key, a daily streak stays alive while yesterday or today was won.
 */
export function computeStats(sessions: FinishedSession[], maxAttempts: number, today: string): GameStatsDto {
    const distribution = new Array<number>(maxAttempts).fill(0);
    let won = 0;
    let run = 0;
    let bestStreak = 0;
    let lastWonDay: string | null = null;

    for (const session of sessions) {
        if (session.status !== "won") {
            run = 0;
            continue;
        }

        won++;
        if (session.score && session.score <= maxAttempts) distribution[session.score - 1]!++;

        if (session.dateKey) {
            run = lastWonDay !== null && lastWonDay === previousDay(session.dateKey) ? run + 1 : 1;
            lastWonDay = session.dateKey;
        } else {
            run++;
        }
        bestStreak = Math.max(bestStreak, run);
    }

    const daily = sessions.some((session) => session.dateKey);
    const stillAlive = !daily || lastWonDay === today || lastWonDay === previousDay(today);

    return {
        played: sessions.length,
        won,
        currentStreak: stillAlive ? run : 0,
        bestStreak,
        distribution,
    };
}

function previousDay(dateKey: string): string {
    const date = new Date(`${dateKey}T00:00:00Z`);
    date.setUTCDate(date.getUTCDate() - 1);
    return date.toISOString().slice(0, 10);
}
