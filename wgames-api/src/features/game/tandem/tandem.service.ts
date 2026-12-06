import { AppError } from "@wgames/shared";
import type { Language, TandemSessionDto } from "@wgames/shared";
import { BaseGameService } from "../base-game-service";
import { gameRepository } from "../game.repository";
import type { GameRow, GameSessionRow } from "../game-row.type";
import { addDays, parisDateKey } from "../paris-date.function";
import { dailyWordRepository } from "../lexiq/daily-word.repository";
import { generateGrid, helpOf } from "./tandem-engine";

/** Grid number 1, when no word of the day tells the number of the day. */
const FIRST_DAY = "2026-12-01";

type TandemState = {
    givens: string;
    solution: string;
    puzzleNumber: number;
    /** The solved grid, once sent. Named as in Lexiq, for the rules that count moves. */
    guesses: string[];
};

/** The number of the day, the same as the French word of the day: the daily games are counted together. */
export async function tandemNumber(dateKey: string): Promise<number> {
    const word = await dailyWordRepository.findForDate("fr", 5, dateKey);
    return word?.number ?? Math.round((Date.parse(dateKey) - Date.parse(FIRST_DAY)) / 86_400_000) + 1;
}

class TandemService extends BaseGameService<TandemSessionDto> {
    public readonly engine = "tandem";

    protected async _createState(_game: GameRow, _language: Language, dateKey: string | null): Promise<TandemState> {
        const day = dateKey ?? parisDateKey();
        return { ...generateGrid(`tandem ${day}`, helpOf(day)), puzzleNumber: await tandemNumber(day), guesses: [] };
    }

    /** Today's grid, or yesterday's left unfinished. */
    protected override _acceptsMoves(session: GameSessionRow): boolean {
        return session.status === "playing" && session.date_key !== null && session.date_key >= addDays(parisDateKey(), -1);
    }

    /** The player works on their own copy: only a finished grid is sent, and the time is the score. */
    protected async _executeAction(session: GameSessionRow, _game: GameRow, action: unknown): Promise<GameSessionRow> {
        const state = stateOf(session);
        const grid = (action as { guess?: unknown } | null)?.guess;
        if (typeof grid !== "string" || grid !== state.solution) {
            throw AppError.badRequest("This grid is not solved.", "WRONG_GRID");
        }

        // The browser counts the time spent on the grid, never more than the time since it was opened.
        const since = Math.max(1, Math.round((Date.now() - session.started_at.getTime()) / 1000));
        const spent = Number((action as { seconds?: unknown }).seconds);
        const seconds = Number.isInteger(spent) && spent >= 1 ? Math.min(spent, since) : since;
        const saved = await gameRepository.saveProgress(session, { ...state, guesses: [grid] }, "won", seconds);
        if (!saved) throw AppError.conflict("The game changed in the meantime. Reload it.", "SESSION_CHANGED");
        return saved;
    }

    protected _buildSessionDto(session: GameSessionRow, _game: GameRow): TandemSessionDto {
        const { givens, solution, puzzleNumber } = stateOf(session);
        return {
            ...this._baseDto(session),
            puzzleNumber,
            givens,
            solution: session.status === "playing" ? null : solution,
        };
    }
}

function stateOf(session: GameSessionRow): TandemState {
    return session.state as unknown as TandemState;
}

export const tandemService = new TandemService();
