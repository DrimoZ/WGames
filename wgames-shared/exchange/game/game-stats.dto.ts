/** A player's results for one game in one language. */
export type GameStatsDto = {
    played: number;
    won: number;
    /** Daily games: won days in a row, still alive until the next day is missed. Other games: wins in a row. */
    currentStreak: number;
    bestStreak: number;
    /** Daily games: saved freezes, each covers a day with no game. One is earned every 7 days in a row, 2 at most. */
    freezes: number;
    /** Days of the current streak covered by a freeze, as YYYY-MM-DD. */
    frozenDays: string[];
    /** Lowest score of a won game: the best time in Tandem, in seconds. */
    bestScore: number | null;
    /** distribution[i] is the number of games won in i + 1 guesses. */
    distribution: number[];
};
