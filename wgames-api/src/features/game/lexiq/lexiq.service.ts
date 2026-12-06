import type { EvaluatedGuess, GameSessionStatus, Language, LexiqConfig, LexiqSessionDto } from "@wgames/shared";
import { AppError, isLexiqConfig } from "@wgames/shared";
import { BaseGameService } from "../base-game-service";
import { gameRepository } from "../game.repository";
import type { GameRow, GameSessionRow } from "../game-row.type";
import { dailyWordRepository } from "./daily-word.repository";
import { wordRepository } from "./word.repository";
import { definitionOf } from "./definitions";
import { evaluateGuess, findHardModeViolation, normalizeWord, remainingAfter, type HardModeViolation } from "./lexiq-engine";

const MAX_GUESS_INPUT_LENGTH = 32;

type LexiqState = {
    answer: string;
    puzzleNumber: number | null;
    guesses: EvaluatedGuess[];
    /** Answers still possible after each guess, worked out once the game ends by a guess. */
    remaining?: number[];
};

class LexiqService extends BaseGameService<LexiqSessionDto> {
    public readonly engine = "lexiq";

    protected async _createState(game: GameRow, language: Language, dateKey: string | null): Promise<LexiqState> {
        const { wordLength } = configOf(game);

        if (dateKey) {
            const daily = await dailyWordRepository.findForDate(language, wordLength, dateKey);
            if (!daily) throw AppError.unavailable("No word is scheduled for today.", "DAILY_WORD_MISSING");
            return { answer: daily.word, puzzleNumber: daily.number, guesses: [] };
        }

        const answer = await wordRepository.randomAnswer(language, wordLength);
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
        if (!(await wordRepository.exists(session.language, guess))) {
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

        const remaining = status === "playing"
            ? undefined
            : remainingAfter(await wordRepository.answers(session.language, config.wordLength), guesses);
        const saved = await gameRepository.saveProgress(session, { ...state, guesses, remaining }, status, won ? guesses.length : null);
        if (!saved) throw AppError.conflict("The game changed in the meantime. Reload it.", "SESSION_CHANGED");
        return saved;
    }

    protected _buildSessionDto(session: GameSessionRow, game: GameRow): LexiqSessionDto {
        const config = configOf(game);
        const state = stateOf(session);
        const over = session.status !== "playing";
        const definition = over ? definitionOf(session.language, state.answer) : null;

        return {
            ...this._baseDto(session),
            mode: config.mode,
            wordLength: config.wordLength,
            maxAttempts: config.maxAttempts,
            attempts: state.guesses.length,
            guesses: config.mode === "hardcore" && !over ? state.guesses.slice(-1) : state.guesses,
            puzzleNumber: state.puzzleNumber,
            answer: over ? state.answer : null,
            ...(definition && { definition }),
            ...(state.remaining && { remaining: state.remaining }),
        };
    }
}

function configOf(game: GameRow): LexiqConfig {
    if (!isLexiqConfig(game.config)) throw new Error(`Game ${game.slug} has an invalid Lexiq config.`);
    return game.config;
}

function stateOf(session: GameSessionRow): LexiqState {
    return session.state as unknown as LexiqState;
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

export const lexiqService = new LexiqService();
