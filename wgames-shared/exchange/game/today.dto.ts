import type { GameSessionStatus } from "./game.type.js";
import type { LetterResult } from "./lexiq/letter-result.type.js";

/** Where the player stands on one daily game today. */
export type TodayGameDto = {
    slug: string;
    wordLength: number;
    maxAttempts: number;
    /** null when no word is scheduled today. */
    puzzleNumber: number | null;
    /** null when not started. */
    status: GameSessionStatus | null;
    score: number | null;
    attempts: number;
    /** The marks of a finished game, row by row, without the letters. */
    marks: LetterResult[][] | null;
};

/** Today's daily games in one language, for the home page. */
export type TodayDto = {
    dateKey: string;
    games: TodayGameDto[];
};
