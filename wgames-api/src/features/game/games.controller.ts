// features/games/games.controller.ts
import type { HttpNext, HttpRequest, HttpResponse } from "../../api/util/http.type";
import { getRequestId } from "../../api/util/request.id.util";
import { apiResponseBuilder } from "../../api/util/response-builder.class";
import { gameRepository } from "./game.repository";
import { AppError } from "@wgames/shared";
import type { GameDto } from "@wgames/shared";

class GamesController {

    // Life Cycle

    private constructor() {}

    // Interface

    public listGames = async (req: HttpRequest, res: HttpResponse, next: HttpNext): Promise<void> => {
        try {
            const rows = await gameRepository.findAll();

            const games: GameDto[] = rows.map(row => ({
                id:          row.id,
                slug:        row.slug,
                displayName: row.display_name,
                description: row.description,
                engine:      row.engine,
                status:      row.status,
                config:      row.config,
                sortOrder:   row.sort_order,
            }));

            res.status(200).json(apiResponseBuilder.success(games, getRequestId(req)));
        } catch (error) { next(error); }
    };

    public getGame = async (req: HttpRequest, res: HttpResponse, next: HttpNext): Promise<void> => {
        try {
            const slug = req.params["slug"];
            if (!slug) throw AppError.badRequest("Game slug is required.", "MISSING_PARAM");
            if (typeof slug !== 'string') throw AppError.badRequest("Game slug is required.", "INCORRECT_PARAM");

            const row = await gameRepository.findBySlug(slug);
            if (!row) throw AppError.notFound("Game not found.", "GAME_NOT_FOUND");

            const game: GameDto = {
                id:          row.id,
                slug:        row.slug,
                displayName: row.display_name,
                description: row.description,
                engine:      row.engine,
                status:      row.status,
                config:      row.config,
                sortOrder:   row.sort_order,
            };

            res.status(200).json(apiResponseBuilder.success(game, getRequestId(req)));
        } catch (error) { next(error); }
    };

    // Instance

    private static _instance: GamesController;

    public static getInstance(): GamesController {
        if (!GamesController._instance) {
            GamesController._instance = new GamesController();
        }
        return GamesController._instance;
    }
}

export const gamesController = GamesController.getInstance();