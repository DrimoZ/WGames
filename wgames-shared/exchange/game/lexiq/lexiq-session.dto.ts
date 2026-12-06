import type { GameSessionDto } from "../game.type.js";
import type { EvaluatedGuess } from "./letter-result.type.js";
import type { LexiqMode } from "./lexiq-config.type.js";

export type LexiqSessionDto = GameSessionDto & {
    mode: LexiqMode;
    wordLength: number;
    maxAttempts: number;
    attempts: number;
    /** In hardcore mode, only the last guess is sent while the game is on. */
    guesses: EvaluatedGuess[];
    /** Grid number of the daily word, null in free modes. */
    puzzleNumber: number | null;
    /** Only sent once the session is over. */
    answer: string | null;
    /** A short definition of the answer from the Wiktionary, once the session is over, when there is one. */
    definition?: string;
    /** Answers still possible after each guess, once a game ends by a guess. */
    remaining?: number[];
};

export type GuessRequestDto = {
    guess: string;
};
