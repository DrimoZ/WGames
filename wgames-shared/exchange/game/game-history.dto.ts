import type { GameSessionStatus } from "./game.type.js";
import type { Language } from "./language.type.js";
import type { LetterResult } from "./lexiq/letter-result.type.js";

/** One finished game in a player's history. */
export type GameHistoryEntryDto = {
    sessionId: string;
    slug: string;
    language: Language;
    status: Exclude<GameSessionStatus, "playing">;
    /** Lexiq: guesses used to win, null otherwise. Alveo: points. */
    score: number | null;
    /** Daily games only. */
    puzzleNumber: number | null;
    /** The word to find, null in Alveo. */
    answer: string | null;
    /** The marks of each guess, to draw the grid; none in Alveo. */
    marks: LetterResult[][];
    /** Words found in Alveo, null in Lexiq. */
    words: number | null;
    endedAt: string;
};
