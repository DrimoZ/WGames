import type { GameSessionDto } from "@wgames/shared";
import { AppError } from "@wgames/shared";
import type { GameService } from "./game-service.type";
import { gameRepository } from "./game.repository";
import type { GameRow, GameSessionRow } from "./game-row.type";

export abstract class BaseGameService implements GameService {
    public abstract readonly engine: string;

    public async startSession(
        gameId: string,
        userId: string,
        options?: Record<string, unknown>,
    ): Promise<GameSessionDto> {
        const game = await gameRepository.findById(gameId);
        if (!game) throw AppError.notFound("Game not found.", "GAME_NOT_FOUND");
        if (game.status !== "active") throw AppError.badRequest("This game is currently unavailable.", "GAME_UNAVAILABLE");
        if (game.engine !== this.engine) throw AppError.badRequest("Game engine mismatch.", "ENGINE_MISMATCH");

        const config  = game.config as Record<string, unknown>;
        const dateKey = config["mode"] === "daily" ? this._todayKey() : null;

        const session = await gameRepository.createSession({ gameId, userId, dateKey });

        if (!session) {
            const existing = await gameRepository.findSession(gameId, userId, dateKey);
            return this._buildSessionDto(existing!);
        }

        return this._initSession(session.id, game, userId, options);
    }

    public async getSession(
        sessionId: string,
        userId: string,
    ): Promise<GameSessionDto> {
        const session = await gameRepository.findSessionById(sessionId);
        if (!session) throw AppError.notFound("Session not found.", "SESSION_NOT_FOUND");

        this._assertSessionOwner(session, userId);

        return this._buildSessionDto(session);
    }

    public async submitAction(
        sessionId: string,
        userId: string,
        action: unknown,
    ): Promise<GameSessionDto> {
        const session = await gameRepository.findSessionById(sessionId);
        if (!session) throw AppError.notFound("Session not found.", "SESSION_NOT_FOUND");

        this._assertSessionOwner(session, userId);

        if (session.status !== "playing") {
            throw AppError.badRequest("This session is already finished.", "SESSION_FINISHED");
        }

        return this._executeAction(session, userId, action);
    }

    public async abandonSession(
        sessionId: string,
        userId: string,
    ): Promise<void> {
        const session = await gameRepository.findSessionById(sessionId);
        if (!session) throw AppError.notFound("Session not found.", "SESSION_NOT_FOUND");

        this._assertSessionOwner(session, userId);

        if (session.status !== "playing") {
            throw AppError.badRequest("Session is already finished.", "SESSION_FINISHED");
        }

        await gameRepository.updateSessionStatus(sessionId, "abandoned");
    }

    // ── Abstraites ────────────────────────────────────────────────────────────

    protected abstract _initSession(
        sessionId: string,
        game: GameRow,
        userId: string,
        options?: Record<string, unknown>,
    ): Promise<GameSessionDto>;

    protected abstract _executeAction(
        session: GameSessionRow,
        userId: string,
        action: unknown,
    ): Promise<GameSessionDto>;

    protected abstract _buildSessionDto(
        session: GameSessionRow,
    ): Promise<GameSessionDto>;

    // ── Helpers ───────────────────────────────────────────────────────────────

    /** Daily key (YYYY-MM-DD). Days roll over at midnight Paris time for every player. */
    protected _todayKey(): string {
        return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(new Date());
    }

    protected _assertSessionOwner(session: GameSessionRow, userId: string): void {
        if (session.user_id !== userId) {
            throw AppError.forbidden("You do not own this session.", "SESSION_ACCESS_DENIED");
        }
    }
}