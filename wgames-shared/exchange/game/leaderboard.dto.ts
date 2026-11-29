export const LEADERBOARD_PERIODS = ["day", "week", "streak"] as const;
export type LeaderboardPeriod = (typeof LEADERBOARD_PERIODS)[number];

export type LeaderboardEntryDto = {
    /** Shared by players with the same results. */
    rank: number;
    displayName: string;
    /** Day: guesses used. Week: words found. Streak: days in a row. */
    score: number;
    /** Time spent on the words counted, 0 for streaks. */
    durationSeconds: number;
    isMe: boolean;
};

/** A daily game's ranking in one language. Guests are not listed. */
export type LeaderboardDto = {
    period: LeaderboardPeriod;
    /** Today, in Paris. */
    dateKey: string;
    /** Players ranked, not only the ones listed. */
    players: number;
    top: LeaderboardEntryDto[];
    /** The current player when ranked, even outside the top. */
    me: LeaderboardEntryDto | null;
};
