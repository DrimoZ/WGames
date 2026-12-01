import type { GameSessionStatus } from "./game.type.js";
import type { LetterResult } from "./lexiq/letter-result.type.js";

/** A past word of the day that can be played again. */
export type ArchiveEntryDto = {
    dateKey: string;
    puzzleNumber: number;
    /** The player's game of that word, in the daily game or replayed; null when never started. */
    status: GameSessionStatus | null;
    /** Guesses used when the word was found. */
    score: number | null;
    /** The word and the marks of each guess, once the game is over. */
    answer: string | null;
    marks: LetterResult[][] | null;
};
