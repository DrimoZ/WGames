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

import type { TodayTandemDto } from "./tandem.js";

/** Where the player stands on today's Alveo grid. */
export type TodayAlveoDto = {
    puzzleNumber: number;
    /** null when not started. */
    status: GameSessionStatus | null;
    points: number;
    /** null until the game is started. */
    goal: number | null;
    words: number;
};

/** Today's daily games in one language, for the home page. */
export type TodayDto = {
    dateKey: string;
    games: TodayGameDto[];
    /** null when no grid is scheduled today. */
    alveo: TodayAlveoDto | null;
    /** null when the game is unavailable. */
    tandem: TodayTandemDto | null;
};
