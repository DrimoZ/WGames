import type { ScheduledWordDto } from "@wgames/shared";
import { databaseService } from "../../../system/database/database.service";

export type DailyWord = {
    word: string;
    /** Grid number shown when sharing a result. */
    number: number;
};

export type ScheduleResult = {
    language: string;
    length: number;
    added: number;
    /** Answers never picked yet. The schedule stops growing when this reaches 0. */
    unusedLeft: number;
};

class DailyWordRepository {
    /** @returns null when no word is scheduled for that day. */
    public async findForDate(language: string, length: number, dateKey: string): Promise<DailyWord | null> {
        const result = await databaseService.query<DailyWord>(
            `SELECT w.word, d.number
             FROM daily_words d
             JOIN words w ON w.id = d.word_id
             WHERE d.language = $1 AND d.length = $2 AND d.date_key = $3::date`,
            [language, length, dateKey],
        );
        return result.rows[0] ?? null;
    }

    public async listFrom(language: string, today: string): Promise<ScheduledWordDto[]> {
        const result = await databaseService.query<ScheduledWordDto>(
            `SELECT to_char(d.date_key, 'YYYY-MM-DD') AS "dateKey", d.length, d.number AS "puzzleNumber", w.word
             FROM daily_words d
             JOIN words w ON w.id = d.word_id
             WHERE d.language = $1 AND d.date_key >= $2::date
             ORDER BY d.length, d.date_key`,
            [language, today],
        );
        return result.rows;
    }

    /**
     * Gives a day another word, picked among the answers never scheduled.
     * @returns false when the day is not scheduled or no answer is left.
     */
    public async replaceDay(language: string, length: number, dateKey: string): Promise<boolean> {
        const result = await databaseService.query(
            `UPDATE daily_words d SET word_id = p.id
             FROM (
                SELECT id FROM words w
                WHERE game_type = 'lexiq' AND language = $1 AND length = $2 AND is_playable
                  AND NOT EXISTS (SELECT 1 FROM daily_words used WHERE used.word_id = w.id)
                ORDER BY random()
                LIMIT 1
             ) p
             WHERE d.language = $1 AND d.length = $2 AND d.date_key = $3::date`,
            [language, length, dateKey],
        );
        return (result.rowCount ?? 0) > 0;
    }

    /**
     * Gives another word to the days after `today` whose word is no longer an answer. Their number is kept,
     * and today's word stays: games may be under way.
     * @returns the number of days changed.
     */
    public async replaceRetired(today: string): Promise<number> {
        const result = await databaseService.query(
            `WITH stale AS (
                SELECT d.date_key, d.language, d.length,
                       row_number() OVER (PARTITION BY d.language, d.length ORDER BY d.date_key) AS rank
                FROM daily_words d
                JOIN words w ON w.id = d.word_id
                WHERE d.date_key > $1::date AND NOT w.is_playable
             ),
             picks AS (
                SELECT id, language, length, row_number() OVER (PARTITION BY language, length ORDER BY random()) AS rank
                FROM words w
                WHERE game_type = 'lexiq' AND is_playable
                  AND NOT EXISTS (SELECT 1 FROM daily_words d WHERE d.word_id = w.id)
             )
             UPDATE daily_words d SET word_id = p.id
             FROM stale s
             JOIN picks p ON p.language = s.language AND p.length = s.length AND p.rank = s.rank
             WHERE d.language = s.language AND d.length = s.length AND d.date_key = s.date_key`,
            [today],
        );
        return result.rowCount ?? 0;
    }

    /**
     * Schedules a word for every day from today to `today + daysAhead`, for each language and length
     * that has answers. Words are picked at random among the ones never scheduled.
     * Days already scheduled are kept, so it is safe to run again or from two instances.
     */
    public async scheduleAhead(today: string, daysAhead: number): Promise<ScheduleResult[]> {
        const series = await databaseService.query<{ language: string; length: number }>(
            `SELECT DISTINCT language, length FROM words
             WHERE game_type = 'lexiq' AND is_playable
             ORDER BY language, length`,
        );

        const results: ScheduleResult[] = [];

        for (const { language, length } of series.rows) {
            const inserted = await databaseService.query(
                `WITH series AS (
                    SELECT GREATEST(MAX(date_key) + 1, $3::date) AS first_day, COALESCE(MAX(number), 0) AS last_number
                    FROM daily_words
                    WHERE language = $1 AND length = $2
                 ),
                 days AS (
                    SELECT first_day + i AS day, last_number + i + 1 AS number, i + 1 AS rank
                    FROM series, generate_series(0, ($3::date + $4::int) - first_day) AS i
                 ),
                 picks AS (
                    SELECT id, row_number() OVER (ORDER BY random()) AS rank
                    FROM words w
                    WHERE language = $1 AND length = $2 AND game_type = 'lexiq' AND is_playable
                      AND NOT EXISTS (SELECT 1 FROM daily_words d WHERE d.word_id = w.id)
                 )
                 INSERT INTO daily_words (date_key, language, length, word_id, number)
                 SELECT day, $1, $2, id, number
                 FROM days
                 JOIN picks USING (rank)
                 ON CONFLICT DO NOTHING`,
                [language, length, today, daysAhead],
            );

            const unused = await databaseService.query<{ count: string }>(
                `SELECT COUNT(*) AS count FROM words w
                 WHERE language = $1 AND length = $2 AND game_type = 'lexiq' AND is_playable
                   AND NOT EXISTS (SELECT 1 FROM daily_words d WHERE d.word_id = w.id)`,
                [language, length],
            );

            results.push({
                language,
                length,
                added: inserted.rowCount ?? 0,
                unusedLeft: Number(unused.rows[0]!.count),
            });
        }

        return results;
    }
}

export const dailyWordRepository = new DailyWordRepository();
