import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { computeStats, type FinishedSession } from "./game-stats.function";

const won = (score: number, dateKey: string | null = null): FinishedSession => ({ status: "won", score, dateKey });
const lost = (dateKey: string | null = null): FinishedSession => ({ status: "lost", score: null, dateKey });

describe("computeStats", () => {
    it("has nothing for a new player", () => {
        assert.deepEqual(computeStats([], 6, "2026-06-20"), {
            played: 0,
            won: 0,
            currentStreak: 0,
            bestStreak: 0,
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
