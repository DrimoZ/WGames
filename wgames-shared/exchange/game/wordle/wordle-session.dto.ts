import type { GameSessionDto } from "../game.type.js";
import type { EvaluatedGuess } from "./letter-result.type.js";
import type { WordleMode } from "./wordle-config.type.js";

export type WordleSessionDto = GameSessionDto & {
    mode: WordleMode;
    wordLength: number;
    maxAttempts: number;
    attempts: number;
    /** In hardcore mode, only the last guess is sent while the game is on. */
    guesses: EvaluatedGuess[];
    /** Grid number of the daily word, null in free modes. */
    puzzleNumber: number | null;
    /** Only sent once the session is over. */
    answer: string | null;
};

export type GuessRequestDto = {
    guess: string;
};
