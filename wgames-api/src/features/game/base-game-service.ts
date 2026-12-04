import type { GameEngine, GameSessionDto, Language } from "@wgames/shared";
import { AppError } from "@wgames/shared";
import { gameRepository } from "./game.repository";
import type { GameRow, GameSessionRow } from "./game-row.type";
import { addDays, parisDateKey } from "./paris-date.function";

/**
 * Session lifecycle shared by every game. An engine only decides the initial state,
 * how a move changes it and what the client may see of it.
 */
export abstract class BaseGameService<TDto extends GameSessionDto = GameSessionDto> {
    public abstract readonly engine: GameEngine;

    /**
     * Resumes today's session (daily modes, or yesterday's as a catch-up), the one of `date` (archives) or the unfinished one
     * (free modes) in this language, otherwise starts a new one.
     */
    public async startSession(game: GameRow, userId: string, language: Language, date?: unknown): Promise<TDto> {
        if (game.status !== "active") throw AppError.badRequest("This game is currently unavailable.", "GAME_UNAVAILABLE");
        if (game.engine !== this.engine) throw AppError.badRequest("Game engine mismatch.", "ENGINE_MISMATCH");

        const dateKey = game.config["mode"] === "daily"
            ? requireDailyDate(date)
            : game.config["mode"] === "archive" ? requirePastDate(date) : null;
        // A day finished in the daily game is shown as it was played, even over a replay left halfway.
        if (game.config["mode"] === "archive") {
            const played = await gameRepository.findFinishedDailyOfDay(userId, language, Number(game.config["wordLength"]), dateKey!);
            if (played) return this._buildSessionDto(played, game);
        }

        const existing = dateKey
            ? await gameRepository.findDailySession(game.id, userId, language, dateKey)
            : await gameRepository.findPlayingSession(game.id, userId, language);
        if (existing) return this._buildSessionDto(existing, game);

        // A word already replayed in the archive would be a free catch-up.
        // Only the word games share a day between the daily game and the archive.
        const catchUp = game.config["mode"] === "daily" && dateKey !== parisDateKey() && game.config["wordLength"] !== undefined;
        if (catchUp && await gameRepository.hasPlayedDay(userId, language, Number(game.config["wordLength"]), dateKey!)) {
            throw AppError.badRequest("This day was already played.", "DAY_ALREADY_PLAYED");
        }

        const state = await this._createState(game, language, dateKey);
        const created = await gameRepository.createSession({ gameId: game.id, userId, language, dateKey, state });

        // null: the same daily session was created by a parallel request.
        const session = created ?? await gameRepository.findDailySession(game.id, userId, language, dateKey!);
        return this._buildSessionDto(session!, game);
    }

    public async getSession(session: GameSessionRow, game: GameRow, userId: string): Promise<TDto> {
        this._assertSessionOwner(session, userId);
        return this._buildSessionDto(session, game);
    }

    public async submitAction(session: GameSessionRow, game: GameRow, userId: string, action: unknown): Promise<TDto> {
        this._assertSessionOwner(session, userId);
        if (!this._acceptsMoves(session)) throw AppError.badRequest("This session is already finished.", "SESSION_FINISHED");
        return this._buildSessionDto(await this._executeAction(session, game, action), game);
    }

    protected _acceptsMoves(session: GameSessionRow): boolean {
        return session.status === "playing";
    }

    public async abandonSession(session: GameSessionRow, game: GameRow, userId: string): Promise<TDto> {
        this._assertSessionOwner(session, userId);
        this._assertPlaying(session);

        const ended = await gameRepository.abandonSession(session.id);
        if (!ended) throw AppError.badRequest("This session is already finished.", "SESSION_FINISHED");
        return this._buildSessionDto(ended, game);
    }

    protected abstract _createState(game: GameRow, language: Language, dateKey: string | null): Promise<Record<string, unknown>>;

    /** Applies a move and saves it. @returns the saved session. */
    protected abstract _executeAction(session: GameSessionRow, game: GameRow, action: unknown): Promise<GameSessionRow>;

    protected abstract _buildSessionDto(session: GameSessionRow, game: GameRow): TDto;

    protected _baseDto(session: GameSessionRow): GameSessionDto {
        return {
            id: session.id,
            gameId: session.game_id,
            status: session.status,
            language: session.language,
            dateKey: session.date_key,
            startedAt: session.started_at.toISOString(),
            endedAt: session.ended_at?.toISOString() ?? null,
            score: session.score,
        };
    }

    private _assertSessionOwner(session: GameSessionRow, userId: string): void {
        if (session.user_id !== userId) {
            throw AppError.forbidden("You do not own this session.", "SESSION_ACCESS_DENIED");
        }
    }

    private _assertPlaying(session: GameSessionRow): void {
        if (session.status !== "playing") {
            throw AppError.badRequest("This session is already finished.", "SESSION_FINISHED");
        }
    }
}

/** Today in Paris, or yesterday: the word of the day before can still be caught up for the streak. */
function requireDailyDate(date: unknown): string {
    const today = parisDateKey();
    if (date === undefined || date === null || date === today) return today;
    if (date !== addDays(today, -1)) {
        throw AppError.badRequest("A daily word is played today or caught up the day after.", "INVALID_DATE");
    }
    return date;
}

/** A day before today in Paris, as YYYY-MM-DD: today's word is only played in the daily game. */
function requirePastDate(date: unknown): string {
    const valid = typeof date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(date) && !Number.isNaN(Date.parse(date));
    if (!valid || date >= parisDateKey()) {
        throw AppError.badRequest("Pick a past day, as YYYY-MM-DD.", "INVALID_DATE");
    }
    return date;
}
