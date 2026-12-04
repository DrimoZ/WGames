import { AppError } from "@wgames/shared";
import type { AlveoSessionDto, GameSessionStatus, Language } from "@wgames/shared";
import { BaseGameService } from "../base-game-service";
import { gameRepository } from "../game.repository";
import type { GameRow, GameSessionRow } from "../game-row.type";
import { normalizeWord } from "../lexiq/lexiq-engine";
import { addDays, parisDateKey } from "../paris-date.function";
import { fitsGrid, goalOf, MAX_WORD_LENGTH, MIN_WORD_LENGTH, pointsOf } from "./alveo-engine";
import { hiveRepository } from "./hive.repository";

const MAX_INPUT_LENGTH = 32;

type AlveoState = {
    letters: string;
    puzzleNumber: number;
    goal: number;
    commonPoints: number;
    commonWords: number;
    /** Words found. Named as in Lexiq: a game without one counts as only opened when a guest signs in. */
    guesses: string[];
};

class AlveoService extends BaseGameService<AlveoSessionDto> {
    public readonly engine = "alveo";

    protected async _createState(_game: GameRow, language: Language, dateKey: string | null): Promise<AlveoState> {
        const hive = dateKey ? await hiveRepository.findForDate(language, dateKey) : null;
        if (!hive) throw AppError.unavailable("No grid is scheduled for this day.", "DAILY_WORD_MISSING");

        const common = await hiveRepository.findCommonWords(language, hive.letters);
        return {
            letters: hive.letters,
            puzzleNumber: hive.number,
            goal: goalOf(common, hive.letters),
            commonPoints: common.reduce((sum, word) => sum + pointsOf(word, hive.letters), 0),
            commonWords: common.length,
            guesses: [],
        };
    }

    /** The day counts once the goal is reached, and words can still be added until the next day is over. */
    protected override _acceptsMoves(session: GameSessionRow): boolean {
        return (session.status === "playing" || session.status === "won")
            && session.date_key !== null && session.date_key >= addDays(parisDateKey(), -1);
    }

    protected async _executeAction(session: GameSessionRow, _game: GameRow, action: unknown): Promise<GameSessionRow> {
        const state = stateOf(session);
        const word = readWord(action, state.letters);

        if (state.guesses.includes(word)) throw AppError.badRequest("This word was already found.", "ALREADY_GUESSED");
        if (!(await hiveRepository.isWord(session.language, word))) {
            throw AppError.badRequest("This word is not in the word list.", "UNKNOWN_WORD");
        }

        const guesses = [...state.guesses, word];
        const points = totalOf(guesses, state.letters);
        const status: GameSessionStatus = points >= state.goal ? "won" : "playing";

        const saved = await gameRepository.saveProgress(session, { ...state, guesses }, status, points);
        if (!saved) throw AppError.conflict("The game changed in the meantime. Reload it.", "SESSION_CHANGED");
        return saved;
    }

    protected _buildSessionDto(session: GameSessionRow, _game: GameRow): AlveoSessionDto {
        const { letters, puzzleNumber, goal, commonPoints, commonWords, guesses } = stateOf(session);
        return {
            ...this._baseDto(session),
            puzzleNumber,
            letters,
            words: guesses.map(word => ({ word, points: pointsOf(word, letters) })),
            points: totalOf(guesses, letters),
            goal,
            commonPoints,
            commonWords,
        };
    }
}

const totalOf = (words: string[], letters: string) => words.reduce((sum, word) => sum + pointsOf(word, letters), 0);

function stateOf(session: GameSessionRow): AlveoState {
    return session.state as unknown as AlveoState;
}

function readWord(action: unknown, letters: string): string {
    const raw = (action as { guess?: unknown } | null)?.guess;
    if (typeof raw !== "string" || raw.length > MAX_INPUT_LENGTH) {
        throw AppError.badRequest("A word is required.", "INVALID_GUESS");
    }

    const word = normalizeWord(raw);
    if (!/^[A-Z]+$/.test(word) || word.length > MAX_WORD_LENGTH) {
        throw AppError.badRequest("A word can only contain letters.", "INVALID_GUESS");
    }
    if (word.length < MIN_WORD_LENGTH) {
        throw AppError.badRequest(`A word has ${MIN_WORD_LENGTH} letters or more.`, "TOO_SHORT", { minimum: MIN_WORD_LENGTH });
    }
    if (!word.includes(letters[0]!)) {
        throw AppError.badRequest(`The word must use ${letters[0]}.`, "MISSING_CENTER", { letter: letters[0] });
    }
    if (!fitsGrid(word, letters)) throw AppError.badRequest("Only the letters of the grid.", "WRONG_LETTERS");
    return word;
}

export const alveoService = new AlveoService();
