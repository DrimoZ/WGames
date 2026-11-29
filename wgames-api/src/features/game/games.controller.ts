import type { HttpNext, HttpRequest, HttpResponse } from "../../api/util/http.type";
import type { AuthenticatedRequest } from "../../api/util/authenticated-request.type";
import { getRequestId } from "../../api/util/request.id.util";
import { apiResponseBuilder } from "../../api/util/response-builder.class";
import { gameRepository } from "./game.repository";
import type { GameRow, GameSessionRow } from "./game-row.type";
import type { BaseGameService } from "./base-game-service";
import { lexiqService } from "./lexiq/lexiq.service";
import { AppError, AuthError, isLanguage, LANGUAGES } from "@wgames/shared";
import type { GameDto, GameEngine, Language } from "@wgames/shared";
import { computeStats, type FinishedSession } from "./game-stats.function";
import { parisDateKey } from "./paris-date.function";

const SERVICES: Record<GameEngine, BaseGameService> = {
    lexiq: lexiqService,
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

class GamesController {

    private constructor() {}

    public listGames = async (req: HttpRequest, res: HttpResponse, next: HttpNext): Promise<void> => {
        try {
            const rows = await gameRepository.findAll();
            res.status(200).json(apiResponseBuilder.success(rows.map(toGameDto), getRequestId(req)));
        } catch (error) { next(error); }
    };

    public getGame = async (req: HttpRequest, res: HttpResponse, next: HttpNext): Promise<void> => {
        try {
            const game = await findGame(req);
            res.status(200).json(apiResponseBuilder.success(toGameDto(game), getRequestId(req)));
        } catch (error) { next(error); }
    };

    public startSession = async (req: HttpRequest, res: HttpResponse, next: HttpNext): Promise<void> => {
        try {
            const game = await findGame(req);
            const language = requireLanguage((req.body as { language?: unknown } | undefined)?.language);
            const session = await SERVICES[game.engine].startSession(game, playerId(req), language);
            res.status(200).json(apiResponseBuilder.success(session, getRequestId(req)));
        } catch (error) { next(error); }
    };

    /** A player who never played gets empty stats, not an error. */
    public getStats = async (req: HttpRequest, res: HttpResponse, next: HttpNext): Promise<void> => {
        try {
            const game = await findGame(req);
            const language = requireLanguage(req.query["language"]);
            const user = (req as Partial<AuthenticatedRequest>).user;
            const sessions = user ? await gameRepository.findFinishedSessions(game.id, user.sub, language) : [];

            const stats = computeStats(
                sessions.map((row) => ({ status: row.status as FinishedSession["status"], score: row.score, dateKey: row.date_key })),
                Number(game.config["maxAttempts"]) || 0,
                parisDateKey(),
            );
            res.status(200).json(apiResponseBuilder.success(stats, getRequestId(req)));
        } catch (error) { next(error); }
    };

    public getSession = async (req: HttpRequest, res: HttpResponse, next: HttpNext): Promise<void> => {
        try {
            const userId = playerId(req);
            const { session, game } = await findSession(req);
            const dto = await SERVICES[game.engine].getSession(session, game, userId);
            res.status(200).json(apiResponseBuilder.success(dto, getRequestId(req)));
        } catch (error) { next(error); }
    };

    public submitGuess = async (req: HttpRequest, res: HttpResponse, next: HttpNext): Promise<void> => {
        try {
            const userId = playerId(req);
            const { session, game } = await findSession(req);
            const dto = await SERVICES[game.engine].submitAction(session, game, userId, req.body);
            res.status(200).json(apiResponseBuilder.success(dto, getRequestId(req)));
        } catch (error) { next(error); }
    };

    public abandonSession = async (req: HttpRequest, res: HttpResponse, next: HttpNext): Promise<void> => {
        try {
            const userId = playerId(req);
            const { session, game } = await findSession(req);
            const dto = await SERVICES[game.engine].abandonSession(session, game, userId);
            res.status(200).json(apiResponseBuilder.success(dto, getRequestId(req)));
        } catch (error) { next(error); }
    };

    private static _instance: GamesController;

    public static getInstance(): GamesController {
        if (!GamesController._instance) {
            GamesController._instance = new GamesController();
        }
        return GamesController._instance;
    }
}

function toGameDto(row: GameRow): GameDto {
    return {
        id:          row.id,
        slug:        row.slug,
        displayName: row.display_name,
        description: row.description,
        engine:      row.engine,
        status:      row.status,
        config:      row.config,
        sortOrder:   row.sort_order,
    };
}

function requireLanguage(language: unknown): Language {
    if (!isLanguage(language)) {
        throw AppError.badRequest(`The language must be one of: ${LANGUAGES.join(", ")}.`, "UNSUPPORTED_LANGUAGE", {
            supported: LANGUAGES,
        });
    }
    return language;
}

function playerId(req: HttpRequest): string {
    const user = (req as Partial<AuthenticatedRequest>).user;
    if (!user) throw AuthError.missingToken();
    return user.sub;
}

async function findGame(req: HttpRequest): Promise<GameRow> {
    const game = await gameRepository.findBySlug(String(req.params["slug"]));
    if (!game) throw AppError.notFound("Game not found.", "GAME_NOT_FOUND");
    return game;
}

async function findSession(req: HttpRequest): Promise<{ session: GameSessionRow; game: GameRow }> {
    const id = String(req.params["id"]);
    // Not a UUID: Postgres would reject the cast with a 500.
    const session = UUID.test(id) ? await gameRepository.findSessionById(id) : null;
    if (!session) throw AppError.notFound("Session not found.", "SESSION_NOT_FOUND");

    const game = await gameRepository.findById(session.game_id);
    return { session, game: game! };
}

export const gamesController = GamesController.getInstance();
