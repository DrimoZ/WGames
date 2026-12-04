import type { GameSessionDto } from "./game.type.js";

/** A grid of Alveo as the player sees it. The words of the grid are never sent. */
export type AlveoSessionDto = GameSessionDto & {
    puzzleNumber: number;
    /** Seven letters, the center one first. */
    letters: string;
    /** Words found, in the order they were found. */
    words: { word: string; points: number }[];
    points: number;
    /** Points that make the day count. */
    goal: number;
    /** Points and number of the common words. Rare words score on top of them. */
    commonPoints: number;
    commonWords: number;
};
