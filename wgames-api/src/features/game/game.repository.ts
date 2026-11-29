import { databaseService } from "../../system/database/database.service";
import type { GameSessionStatus, Language } from "@wgames/shared";
import type { CreateGameSessionRecord, DailyRankRow, GameRow, GameSessionRow, HistoryRow } from "./game-row.type";

class GameRepository {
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
            `INSERT INTO game_sessions (game_id, user_id, language, date_key, state)
             VALUES ($1, $2, $3, $4, $5)
             ON CONFLICT (game_id, user_id, date_key, language) WHERE date_key IS NOT NULL DO NOTHING
             RETURNING *`,
            [record.gameId, record.userId, record.language, record.dateKey, record.state],
        );
        return result.rows[0] ?? null;
    }

    public async findDailySession(
        gameId: string,
        userId: string,
        language: Language,
        dateKey: string,
    ): Promise<GameSessionRow | null> {
        const result = await databaseService.query<GameSessionRow>(
            `SELECT * FROM game_sessions WHERE game_id = $1 AND user_id = $2 AND language = $3 AND date_key = $4`,
            [gameId, userId, language, dateKey],
        );
        return result.rows[0] ?? null;
    }

    /** The unfinished session of a game without a daily date, if any. */
    public async findPlayingSession(gameId: string, userId: string, language: Language): Promise<GameSessionRow | null> {
        const result = await databaseService.query<GameSessionRow>(
            `SELECT * FROM game_sessions
             WHERE game_id = $1 AND user_id = $2 AND language = $3 AND date_key IS NULL AND status = 'playing'
             ORDER BY started_at DESC
             LIMIT 1`,
            [gameId, userId, language],
        );
        return result.rows[0] ?? null;
    }

    /**
     * Saves a move only if the session still has the state it was read with.
     * @returns null when another request changed the session in between.
     */
    public async saveProgress(
        session: GameSessionRow,
        state: Record<string, unknown>,
        status: GameSessionStatus,
        score: number | null,
    ): Promise<GameSessionRow | null> {
        const result = await databaseService.query<GameSessionRow>(
            `UPDATE game_sessions
             SET state    = $2,
                 status   = $3::game_session_status,
                 score    = $4,
                 ended_at = CASE WHEN $3::game_session_status = 'playing' THEN NULL ELSE NOW() END
             WHERE id = $1 AND status = 'playing' AND state = $5::jsonb
             RETURNING *`,
            [session.id, state, status, score, session.state],
        );
        return result.rows[0] ?? null;
    }

    /**
     * Winners of a daily game on one day, fewest guesses first, then fastest. Guests are left out.
     * @returns the first `limit` ranks, plus the given player's row when they are ranked lower.
     */
    public async findDailyRanking(
        gameId: string,
        language: Language,
        dateKey: string,
        limit: number,
        userId: string | null,
    ): Promise<DailyRankRow[]> {
        const result = await databaseService.query<DailyRankRow>(
            `WITH ranked AS (
                 SELECT s.user_id,
                        u.display_name,
                        s.score,
                        EXTRACT(EPOCH FROM s.ended_at - s.started_at)::int AS duration_seconds,
                        RANK() OVER (ORDER BY s.score, s.ended_at - s.started_at)::int AS rank,
                        COUNT(*) OVER ()::int AS players
                 FROM game_sessions s
                 JOIN users u ON u.id = s.user_id
                 WHERE s.game_id = $1 AND s.language = $2 AND s.date_key = $3
                   AND s.status = 'won' AND u.role <> 'GUEST'
             )
             SELECT * FROM ranked
             WHERE rank <= $4 OR user_id = $5
             ORDER BY rank, display_name`,
            [gameId, language, dateKey, limit, userId],
        );
        return result.rows;
    }

    /** Finished sessions of a player, oldest first: daily ones by date, the others by end time. */
    public async findFinishedSessions(
        gameId: string,
        userId: string,
        language: Language,
    ): Promise<Pick<GameSessionRow, "status" | "score" | "date_key">[]> {
        const result = await databaseService.query<Pick<GameSessionRow, "status" | "score" | "date_key">>(
            `SELECT status, score, date_key FROM game_sessions
             WHERE game_id = $1 AND user_id = $2 AND language = $3 AND status != 'playing'
             ORDER BY date_key ASC NULLS LAST, ended_at ASC`,
            [gameId, userId, language],
        );
        return result.rows;
    }

    public async findSessionById(sessionId: string): Promise<GameSessionRow | null> {
        const result = await databaseService.query<GameSessionRow>(
            `SELECT * FROM game_sessions WHERE id = $1 LIMIT 1`,
            [sessionId],
        );
        return result.rows[0] ?? null;
    }

    /** @returns null when the session was no longer playing. */
    public async abandonSession(sessionId: string): Promise<GameSessionRow | null> {
        const result = await databaseService.query<GameSessionRow>(
            `UPDATE game_sessions
             SET status = 'abandoned', ended_at = NOW()
             WHERE id = $1 AND status = 'playing'
             RETURNING *`,
            [sessionId],
        );
        return result.rows[0] ?? null;
    }

    /** A player's last finished games, every game and language, newest first. */
    public async findHistory(userId: string, limit: number): Promise<HistoryRow[]> {
        const result = await databaseService.query<HistoryRow>(
            `SELECT s.id, g.slug, s.language, s.status, s.score, s.ended_at,
                    s.state->>'answer' AS answer,
                    (s.state->>'puzzleNumber')::int AS puzzle_number
             FROM game_sessions s
             JOIN games g ON g.id = s.game_id
             WHERE s.user_id = $1 AND s.status != 'playing'
             ORDER BY s.ended_at DESC
             LIMIT $2`,
            [userId, limit],
        );
        return result.rows;
    }
}

export const gameRepository = new GameRepository();