import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { computeStats, dailyStreak, rankStreaks, type FinishedSession } from "./game-stats.function";

const won = (score: number, dateKey: string | null = null): FinishedSession => ({ status: "won", score, dateKey });
const lost = (dateKey: string | null = null): FinishedSession => ({ status: "lost", score: null, dateKey });

describe("computeStats", () => {
    it("has nothing for a new player", () => {
        assert.deepEqual(computeStats([], 6, "2026-06-20"), {
            played: 0,
            won: 0,
            currentStreak: 0,
            bestStreak: 0,
            freezes: 0,
            frozenDays: [],
            bestScore: null,
            distribution: [0, 0, 0, 0, 0, 0],
        });
    });

    it("counts games and wins by number of guesses", () => {
        const stats = computeStats([won(3), won(3), lost(), won(6), { status: "abandoned", score: null, dateKey: null }], 6, "2026-06-20");
        assert.equal(stats.played, 5);
        assert.equal(stats.won, 3);
        assert.deepEqual(stats.distribution, [0, 0, 2, 0, 0, 1]);
    });

    it("counts wins in a row for games without a date", () => {
        const stats = computeStats([won(2), won(4), lost(), won(1), won(5), won(3)], 6, "2026-06-20");
        assert.equal(stats.currentStreak, 3);
        assert.equal(stats.bestStreak, 3);
    });

    it("needs a win on every day for a daily streak", () => {
        const stats = computeStats(
            [won(3, "2026-06-15"), won(4, "2026-06-16"), won(2, "2026-06-18"), won(5, "2026-06-19")],
            6,
            "2026-06-20",
        );
        assert.equal(stats.bestStreak, 2);
        assert.equal(stats.currentStreak, 2);
    });

    it("keeps the daily streak until a day is missed", () => {
        const games = [won(3, "2026-06-18"), won(4, "2026-06-19")];
        assert.equal(computeStats(games, 6, "2026-06-20").currentStreak, 2);
        assert.equal(computeStats(games, 6, "2026-06-21").currentStreak, 0);
    });

    it("breaks the daily streak on a lost day", () => {
        const stats = computeStats([won(3, "2026-06-18"), won(2, "2026-06-19"), lost("2026-06-20")], 6, "2026-06-20");
        assert.equal(stats.currentStreak, 0);
        assert.equal(stats.bestStreak, 2);
    });

    it("follows days across months", () => {
        const stats = computeStats([won(3, "2026-02-28"), won(3, "2026-03-01")], 6, "2026-03-01");
        assert.equal(stats.currentStreak, 2);
    });
});

/** `count` won days in a row, the last one on `last`. */
function wonDays(count: number, last: string): { dateKey: string; won: boolean }[] {
    const lastNoon = Date.parse(`${last}T12:00:00Z`);
    return Array.from({ length: count }, (_, i) => ({
        dateKey: new Date(lastNoon - (count - 1 - i) * 86_400_000).toISOString().slice(0, 10),
        won: true,
    }));
}

describe("dailyStreak", () => {
    it("earns a freeze every 7 days in a row, 2 at most", () => {
        assert.equal(dailyStreak(wonDays(6, "2026-06-19"), "2026-06-20").freezes, 0);
        assert.equal(dailyStreak(wonDays(7, "2026-06-19"), "2026-06-20").freezes, 1);
        assert.equal(dailyStreak(wonDays(21, "2026-06-19"), "2026-06-20").freezes, 2);
    });

    it("spends a freeze on a day with no game and keeps the streak", () => {
        const days = [...wonDays(7, "2026-06-07"), { dateKey: "2026-06-09", won: true }];
        assert.deepEqual(dailyStreak(days, "2026-06-10"), { current: 8, best: 8, freezes: 0, frozenDays: ["2026-06-08"] });
    });

    it("covers the days missed until today, not today itself", () => {
        const streak = dailyStreak(wonDays(14, "2026-06-14"), "2026-06-17");
        assert.equal(streak.current, 14);
        assert.deepEqual(streak.frozenDays, ["2026-06-15", "2026-06-16"]);
        assert.equal(dailyStreak(wonDays(14, "2026-06-14"), "2026-06-18").current, 0);
    });

    it("lets no freeze save a lost day", () => {
        const days = [...wonDays(7, "2026-06-07"), { dateKey: "2026-06-08", won: false }];
        assert.deepEqual(dailyStreak(days, "2026-06-09"), { current: 0, best: 7, freezes: 1, frozenDays: [] });
    });

    it("gives the freeze back once yesterday is caught up", () => {
        const before = dailyStreak(wonDays(7, "2026-06-07"), "2026-06-09");
        assert.deepEqual([before.current, before.freezes], [7, 0]);
        const after = dailyStreak(wonDays(8, "2026-06-08"), "2026-06-09");
        assert.deepEqual([after.current, after.freezes], [8, 1]);
    });
});

describe("rankStreaks", () => {
    const row = (user: string, dateKey: string, status: "won" | "lost" = "won") =>
        ({ user_id: user, display_name: user.toUpperCase(), date_key: dateKey, status });

    it("ranks live streaks, equal ones share a rank, broken ones are left out", () => {
        const rows = [
            row("a", "2026-06-18"), row("a", "2026-06-19"),
            row("b", "2026-06-19"), row("b", "2026-06-20"),
            row("c", "2026-06-20"),
            row("d", "2026-06-19"), row("d", "2026-06-20", "lost"),
        ];
        const ranked = rankStreaks(rows, "2026-06-20", 10, null);
        assert.deepEqual(ranked.map((r) => [r.display_name, r.score, r.rank]), [["A", 2, 1], ["B", 2, 1], ["C", 1, 3]]);
        assert.equal(ranked[0]!.players, 3);
    });

    it("keeps the given player below the top", () => {
        const rows = [row("a", "2026-06-19"), row("a", "2026-06-20"), row("b", "2026-06-20")];
        assert.deepEqual(rankStreaks(rows, "2026-06-20", 1, "b").map((r) => r.user_id), ["a", "b"]);
    });
});
