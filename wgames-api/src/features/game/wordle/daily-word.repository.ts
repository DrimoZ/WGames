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

    protected constructor() {}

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

    /**
     * Schedules a word for every day from today to `today + daysAhead`, for each language and length
     * that has answers. Words are picked at random among the ones never scheduled.
     * Days already scheduled are kept, so it is safe to run again or from two instances.
     */
    public async scheduleAhead(today: string, daysAhead: number): Promise<ScheduleResult[]> {
        const series = await databaseService.query<{ language: string; length: number }>(
            `SELECT DISTINCT language, length FROM words
             WHERE game_type = 'wordle' AND is_playable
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
                    WHERE language = $1 AND length = $2 AND game_type = 'wordle' AND is_playable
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
                 WHERE language = $1 AND length = $2 AND game_type = 'wordle' AND is_playable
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

    private static _instance: DailyWordRepository;

    public static getInstance(): DailyWordRepository {
        if (!DailyWordRepository._instance) {
            DailyWordRepository._instance = new DailyWordRepository();
        }
        return DailyWordRepository._instance;
    }
}

export const dailyWordRepository = DailyWordRepository.getInstance();
