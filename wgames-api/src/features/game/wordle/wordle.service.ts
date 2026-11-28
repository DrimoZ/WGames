import type { EvaluatedGuess, GameSessionStatus, WordleConfig, WordleSessionDto } from "@wgames/shared";
import { AppError, isWordleConfig } from "@wgames/shared";
import { BaseGameService } from "../base-game-service";
import { gameRepository } from "../game.repository";
import type { GameRow, GameSessionRow } from "../game-row.type";
import { dailyWordRepository } from "./daily-word.repository";
import { wordRepository } from "./word.repository";
import { evaluateGuess, findHardModeViolation, normalizeWord, type HardModeViolation } from "./wordle-engine";

// Every game is in French until the front is translated (#26).
const LANGUAGE = "fr";
const MAX_GUESS_INPUT_LENGTH = 32;

type WordleState = {
    answer: string;
    puzzleNumber: number | null;
    guesses: EvaluatedGuess[];
};

class WordleService extends BaseGameService<WordleSessionDto> {
    public readonly engine = "wordle";

    protected async _createState(game: GameRow, dateKey: string | null): Promise<WordleState> {
        const { wordLength } = configOf(game);

        if (dateKey) {
            const daily = await dailyWordRepository.findForDate(LANGUAGE, wordLength, dateKey);
            if (!daily) throw AppError.unavailable("No word is scheduled for today.", "DAILY_WORD_MISSING");
            return { answer: daily.word, puzzleNumber: daily.number, guesses: [] };
        }

        const answer = await wordRepository.randomAnswer(LANGUAGE, wordLength);
        if (!answer) throw AppError.unavailable("No word is available for this game.", "WORDS_MISSING");
        return { answer, puzzleNumber: null, guesses: [] };
    }

    protected async _executeAction(session: GameSessionRow, game: GameRow, action: unknown): Promise<GameSessionRow> {
        const config = configOf(game);
        const state = stateOf(session);
        const guess = readGuess(action, config.wordLength);

        if (state.guesses.some(previous => previous.guess === guess)) {
            throw AppError.badRequest("This word was already tried.", "ALREADY_GUESSED");
        }
        if (!(await wordRepository.exists(LANGUAGE, guess))) {
            throw AppError.badRequest("This word is not in the word list.", "UNKNOWN_WORD");
        }
        if (config.mode === "hardcore") {
            const violation = findHardModeViolation(state.guesses, guess);
            if (violation) throw AppError.badRequest(hardModeMessage(violation), "HARD_MODE_VIOLATION", violation);
        }

        const result = evaluateGuess(state.answer, guess);
        const guesses = [...state.guesses, { guess, result }];
        const won = result.every(letter => letter === "correct");
        const status: GameSessionStatus = won ? "won" : guesses.length >= config.maxAttempts ? "lost" : "playing";

        const saved = await gameRepository.saveProgress(session, { ...state, guesses }, status, won ? guesses.length : null);
        if (!saved) throw AppError.conflict("The game changed in the meantime. Reload it.", "SESSION_CHANGED");
        return saved;
    }

    protected _buildSessionDto(session: GameSessionRow, game: GameRow): WordleSessionDto {
        const config = configOf(game);
        const state = stateOf(session);
        const over = session.status !== "playing";

        return {
            ...this._baseDto(session),
            mode: config.mode,
            wordLength: config.wordLength,
            maxAttempts: config.maxAttempts,
            attempts: state.guesses.length,
            guesses: config.mode === "hardcore" && !over ? state.guesses.slice(-1) : state.guesses,
            puzzleNumber: state.puzzleNumber,
            answer: over ? state.answer : null,
        };
    }
}

function configOf(game: GameRow): WordleConfig {
    if (!isWordleConfig(game.config)) throw new Error(`Game ${game.slug} has an invalid Wordle config.`);
    return game.config;
}

function stateOf(session: GameSessionRow): WordleState {
    return session.state as unknown as WordleState;
}

function readGuess(action: unknown, wordLength: number): string {
    const raw = (action as { guess?: unknown } | null)?.guess;
    if (typeof raw !== "string" || raw.length > MAX_GUESS_INPUT_LENGTH) {
        throw AppError.badRequest("A guess is required.", "INVALID_GUESS");
    }

    const guess = normalizeWord(raw);
    if (!/^[A-Z]+$/.test(guess)) throw AppError.badRequest("A guess can only contain letters.", "INVALID_GUESS");
    if (guess.length !== wordLength) {
        throw AppError.badRequest(`A guess has ${wordLength} letters.`, "WRONG_LENGTH", { expected: wordLength });
    }
    return guess;
}

function hardModeMessage({ letter, position }: HardModeViolation): string {
    return position === undefined
        ? `The guess must use the letter ${letter}.`
        : `The letter ${letter} must stay in position ${position + 1}.`;
}

export const wordleService = new WordleService();
