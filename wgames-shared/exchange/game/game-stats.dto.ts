/** A player's results for one game in one language. */
export type GameStatsDto = {
    played: number;
    won: number;
    /** Daily games: won days in a row, still alive until the next day is missed. Other games: wins in a row. */
    currentStreak: number;
    bestStreak: number;
    /** distribution[i] is the number of games won in i + 1 guesses. */
    distribution: number[];
};
