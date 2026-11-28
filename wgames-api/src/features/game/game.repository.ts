import { databaseService } from "../../system/database/database.service";
import type { CreateGameSessionRecord, GameRow, GameSessionRow } from "./game-row.type";

class GameRepository {

    protected constructor() {}

    public async findAll(): Promise<GameRow[]> {
        const result = await databaseService.query<GameRow>(
            `SELECT * FROM games WHERE status != 'maintenance' ORDER BY sort_order ASC`,
        );
        return result.rows;
    }

    public async findBySlug(slug: string): Promise<GameRow | null> {
        const result = await databaseService.query<GameRow>(
            `SELECT * FROM games WHERE slug = $1 LIMIT 1`,
            [slug],
        );
        return result.rows[0] ?? null;
    }

    public async findById(id: string): Promise<GameRow | null> {
        const result = await databaseService.query<GameRow>(
            `SELECT * FROM games WHERE id = $1 LIMIT 1`,
            [id],
        );
        return result.rows[0] ?? null;
    }

    /** @returns null if the player already has a session for this daily date. */
    public async createSession(record: CreateGameSessionRecord): Promise<GameSessionRow | null> {
        const result = await databaseService.query<GameSessionRow>(
            `INSERT INTO game_sessions (game_id, user_id, date_key)
             VALUES ($1, $2, $3)
             ON CONFLICT (game_id, user_id, date_key) WHERE date_key IS NOT NULL DO NOTHING
             RETURNING *`,
            [record.gameId, record.userId, record.dateKey],
        );
        return result.rows[0] ?? null;
    }

    public async findSession(
        gameId: string,
        userId: string,
        dateKey: string | null,
    ): Promise<GameSessionRow | null> {
        const result = await databaseService.query<GameSessionRow>(
            `SELECT * FROM game_sessions
             WHERE game_id = $1
               AND user_id = $2
               AND ($3::varchar IS NULL OR date_key = $3)
             ORDER BY started_at DESC
             LIMIT 1`,
            [gameId, userId, dateKey],
        );
        return result.rows[0] ?? null;
    }

    public async findSessionById(sessionId: string): Promise<GameSessionRow | null> {
        const result = await databaseService.query<GameSessionRow>(
            `SELECT * FROM game_sessions WHERE id = $1 LIMIT 1`,
            [sessionId],
        );
        return result.rows[0] ?? null;
    }

    public async updateSessionStatus(
        sessionId: string,
        status: "won" | "lost" | "abandoned",
        score?: number,
    ): Promise<GameSessionRow> {
        const result = await databaseService.query<GameSessionRow>(
            `UPDATE game_sessions
             SET status   = $2,
                 ended_at = NOW(),
                 score    = COALESCE($3, score)
             WHERE id = $1
             RETURNING *`,
            [sessionId, status, score ?? null],
        );
        return result.rows[0]!;
    }

    private static _instance: GameRepository;

    public static getInstance(): GameRepository {
        if (!GameRepository._instance) {
            GameRepository._instance = new GameRepository();
        }
        return GameRepository._instance;
    }
}

export const gameRepository = GameRepository.getInstance();