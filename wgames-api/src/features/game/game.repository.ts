import { databaseService } from "../../system/database/database.service";
import type { GameSessionStatus, Language, LeaderboardPeriod } from "@wgames/shared";
import type { ArchiveRow, CreateGameSessionRecord, DailyRankRow, GameRow, GameSessionRow, HistoryRow } from "./game-row.type";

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
     * Saves a move only if the session still has the status and state it was read with. The end time is
     * the first one: Alveo goes on after the day is won.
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
                 ended_at = CASE WHEN $3::game_session_status = 'playing' THEN NULL ELSE COALESCE(ended_at, NOW()) END
             WHERE id = $1 AND status = $6::game_session_status AND state = $5::jsonb
             RETURNING *`,
            [session.id, state, status, score, session.state, session.status],
        );
        return result.rows[0] ?? null;
    }

    /**
     * A daily game's ranking in one language: the top `limit` and the given player wherever they are.
     * Day: today's winners by guesses then time. Week: words found since `fromKey`, then fewer guesses,
     * then less time. Guests are left out.
     */
    public async findRanking(
        period: Exclude<LeaderboardPeriod, "streak">,
        gameId: string,
        language: Language,
        dateKey: string,
        fromKey: string,
        limit: number,
        userId: string | null,
    ): Promise<DailyRankRow[]> {
        // ponytail: scans the game's won sessions on each call, a summary table if rankings get slow.
        const scores = {
            day: `SELECT user_id, score, EXTRACT(EPOCH FROM ended_at - started_at)::int AS duration_seconds,
                         score AS guesses
                  FROM wins WHERE date_key = $3`,
            week: `SELECT user_id, COUNT(*)::int AS score,
                          SUM(EXTRACT(EPOCH FROM ended_at - started_at))::int AS duration_seconds,
                          SUM(score)::int AS guesses
                   FROM wins WHERE date_key BETWEEN $6 AND $3
                   GROUP BY user_id`,
        }[period];
        const best = period === "day" ? "sc.score" : "sc.score DESC";

        const result = await databaseService.query<DailyRankRow>(
            `WITH wins AS (
                 SELECT s.* FROM game_sessions s
                 JOIN users u ON u.id = s.user_id
                 WHERE s.game_id = $1 AND s.language = $2 AND s.status = 'won' AND u.role <> 'GUEST'
             ),
             scores AS (${scores}),
             ranked AS (
                 SELECT sc.user_id, u.display_name, sc.score, sc.duration_seconds,
                        RANK() OVER (ORDER BY ${best}, sc.guesses, sc.duration_seconds)::int AS rank,
                        COUNT(*) OVER ()::int AS players
                 FROM scores sc
                 JOIN users u ON u.id = sc.user_id
             )
             SELECT * FROM ranked
             WHERE rank <= $4 OR user_id = $5
             ORDER BY rank, display_name`,
            // Postgres refuses a parameter the query does not use.
            period === "week" ? [gameId, language, dateKey, limit, userId, fromKey] : [gameId, language, dateKey, limit, userId],
        );
        return result.rows;
    }

    /** Every finished day of a daily game in one language, by player then day. Guests are left out. */
    public async findDailyResults(
        gameId: string,
        language: Language,
    ): Promise<{ user_id: string; display_name: string; date_key: string; status: GameSessionStatus }[]> {
        // ponytail: reads every finished daily session, keep a streak column on users if this gets slow.
        const result = await databaseService.query<{ user_id: string; display_name: string; date_key: string; status: GameSessionStatus }>(
            `SELECT s.user_id, u.display_name, s.date_key, s.status
             FROM game_sessions s
             JOIN users u ON u.id = s.user_id
             WHERE s.game_id = $1 AND s.language = $2 AND s.status <> 'playing' AND u.role <> 'GUEST'
             ORDER BY s.user_id, s.date_key`,
            [gameId, language],
        );
        return result.rows;
    }

    /** Whether the player already has a game of this word length on this day, daily or replayed. */
    public async hasPlayedDay(userId: string, language: Language, wordLength: number, dateKey: string): Promise<boolean> {
        const result = await databaseService.query(
            `SELECT 1 FROM game_sessions s
             JOIN games g ON g.id = s.game_id
             WHERE s.user_id = $1 AND s.language = $2 AND s.date_key = $3
               AND (g.config->>'wordLength')::int = $4
             LIMIT 1`,
            [userId, language, dateKey, wordLength],
        );
        return result.rows.length > 0;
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

    /**
     * Moves a guest's games to an account. When both have the same game of a day, the account's stays,
     * unless it was only opened and the guest's was played. What is not moved stays with the guest.
     */
    public async claimSessions(guestId: string, userId: string): Promise<void> {
        // Not one transaction: the delete only drops games without a guess, so stopping halfway loses nothing.
        await databaseService.query(
            `DELETE FROM game_sessions a USING game_sessions g
             WHERE a.user_id = $2 AND g.user_id = $1
               AND a.game_id = g.game_id AND a.language = g.language AND a.date_key = g.date_key
               AND a.status = 'playing' AND COALESCE(jsonb_array_length(a.state->'guesses'), 0) = 0
               AND (g.status <> 'playing' OR jsonb_array_length(g.state->'guesses') > 0)`,
            [guestId, userId],
        );
        await databaseService.query(
            `UPDATE game_sessions g SET user_id = $2
             WHERE g.user_id = $1 AND NOT EXISTS (
                 SELECT 1 FROM game_sessions a
                 WHERE a.user_id = $2 AND a.game_id = g.game_id AND a.language = g.language AND a.date_key = g.date_key
             )`,
            [guestId, userId],
        );
    }

    /**
     * Scheduled words before `todayKey`, newest first, with the player's game of each day: a finished game
     * first, the daily one before the replay. Answer and guesses only come with a finished game.
     */
    public async findArchive(
        gameId: string,
        language: Language,
        length: number,
        todayKey: string,
        userId: string | null,
        limit: number,
    ): Promise<ArchiveRow[]> {
        const result = await databaseService.query<ArchiveRow>(
            `SELECT to_char(d.date_key, 'YYYY-MM-DD') AS date_key, d.number, c.status, c.score,
                    CASE WHEN c.status <> 'playing' THEN c.state->>'answer' END AS answer,
                    CASE WHEN c.status <> 'playing' THEN c.state->'guesses' END AS guesses
             FROM daily_words d
             LEFT JOIN LATERAL (
                 SELECT s.status, s.score, s.state
                 FROM game_sessions s
                 JOIN games g ON g.id = s.game_id
                 WHERE s.user_id = $5 AND s.language = d.language AND s.date_key = to_char(d.date_key, 'YYYY-MM-DD')
                   AND (g.id = $1 OR (g.config->>'mode' = 'daily' AND (g.config->>'wordLength')::int = d.length))
                 ORDER BY s.status = 'playing', g.id = $1
                 LIMIT 1
             ) c ON TRUE
             WHERE d.language = $2 AND d.length = $3 AND d.date_key < $4::date
             ORDER BY d.date_key DESC
             LIMIT $6`,
            [gameId, language, length, todayKey, userId, limit],
        );
        return result.rows;
    }

    /** Every game of a player, oldest first, for their data export. */
    public async findAllForExport(userId: string): Promise<(GameSessionRow & { slug: string })[]> {
        const result = await databaseService.query<GameSessionRow & { slug: string }>(
            `SELECT s.*, g.slug FROM game_sessions s
             JOIN games g ON g.id = s.game_id
             WHERE s.user_id = $1
             ORDER BY s.started_at`,
            [userId],
        );
        return result.rows;
    }

    /** The player's finished daily game of a past day, for this word length. */
    public async findFinishedDailyOfDay(userId: string, language: Language, wordLength: number, dateKey: string): Promise<GameSessionRow | null> {
        const result = await databaseService.query<GameSessionRow>(
            `SELECT s.* FROM game_sessions s
             JOIN games g ON g.id = s.game_id
             WHERE s.user_id = $1 AND s.language = $2 AND s.date_key = $3 AND s.status <> 'playing'
               AND g.config->>'mode' = 'daily' AND (g.config->>'wordLength')::int = $4
             LIMIT 1`,
            [userId, language, dateKey, wordLength],
        );
        return result.rows[0] ?? null;
    }

    /** The player's sessions of the daily games between two days (YYYY-MM-DD), in one language. */
    public async findCalendar(
        userId: string,
        language: Language,
        fromKey: string,
        toKey: string,
    ): Promise<{ date_key: string; slug: string; status: GameSessionStatus; score: number | null }[]> {
        const result = await databaseService.query<{ date_key: string; slug: string; status: GameSessionStatus; score: number | null }>(
            `SELECT s.date_key, g.slug, s.status, s.score
             FROM game_sessions s
             JOIN games g ON g.id = s.game_id
             WHERE s.user_id = $1 AND s.language = $2 AND g.config->>'mode' = 'daily' AND g.engine = 'lexiq'
               AND s.date_key BETWEEN $3 AND $4
             ORDER BY s.date_key, g.sort_order`,
            [userId, language, fromKey, toKey],
        );
        return result.rows;
    }

    /** A player's last finished games, every game and language, newest first. */
    public async findHistory(userId: string, limit: number): Promise<HistoryRow[]> {
        const result = await databaseService.query<HistoryRow>(
            `SELECT s.id, g.slug, s.language, s.status, s.score, s.ended_at,
                    s.state->>'answer' AS answer,
                    CASE WHEN g.engine = 'lexiq' THEN s.state->'guesses' END AS guesses,
                    CASE WHEN g.engine = 'alveo' THEN jsonb_array_length(s.state->'guesses') END AS words,
                    (s.state->>'puzzleNumber')::int AS puzzle_number
             FROM game_sessions s
             JOIN games g ON g.id = s.game_id
             WHERE s.user_id = $1 AND s.status != 'playing' AND g.engine <> 'tandem'
             ORDER BY s.ended_at DESC
             LIMIT $2`,
            [userId, limit],
        );
        return result.rows;
    }
}

export const gameRepository = new GameRepository();