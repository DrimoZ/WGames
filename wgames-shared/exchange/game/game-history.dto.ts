import type { GameSessionStatus } from "./game.type.js";
import type { Language } from "./language.type.js";
import type { LetterResult } from "./lexiq/letter-result.type.js";

/** One finished game in a player's history. */
export type GameHistoryEntryDto = {
    sessionId: string;
    slug: string;
    language: Language;
    status: Exclude<GameSessionStatus, "playing">;
    /** Guesses used to win, null otherwise. */
    score: number | null;
    /** Daily games only. */
    puzzleNumber: number | null;
    answer: string;
    /** The marks of each guess, to draw the grid. */
    marks: LetterResult[][];
    endedAt: string;
};
