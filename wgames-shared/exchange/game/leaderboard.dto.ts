export type LeaderboardEntryDto = {
    /** Shared by players with the same guesses and time. */
    rank: number;
    displayName: string;
    score: number;
    durationSeconds: number;
    isMe: boolean;
};

/** Today's winners of a daily game in one language. Guests are not listed. */
export type LeaderboardDto = {
    dateKey: string;
    /** Players ranked today, not only the ones listed. */
    players: number;
    top: LeaderboardEntryDto[];
    /** The current player when ranked, even outside the top. */
    me: LeaderboardEntryDto | null;
};
