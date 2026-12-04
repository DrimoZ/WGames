import { LANGUAGES, type Language } from "@wgames/shared";
import { databaseService } from "../../../system/database/database.service";
import { addDays } from "../paris-date.function";
import { findGrids } from "./alveo-engine";

export type Hive = {
    /** Seven letters, the center one first. */
    letters: string;
    number: number;
};

const letterSet = (letters: string) => [...letters].sort().join("");

class HiveRepository {
    /** @returns null when no grid is scheduled for that day. */
    public async findForDate(language: Language, dateKey: string): Promise<Hive | null> {
        const result = await databaseService.query<Hive>(
            `SELECT letters, number FROM daily_hives WHERE language = $1 AND date_key = $2::date`,
            [language, dateKey],
        );
        return result.rows[0] ?? null;
    }

    /** Whether a word is in the Alveo dictionary. @param word uppercase without accents. */
    public async isWord(language: Language, word: string): Promise<boolean> {
        const result = await databaseService.query(
            `SELECT 1 FROM words WHERE word = $1 AND game_type = 'alveo' AND language = $2`,
            [word, language],
        );
        return (result.rowCount ?? 0) > 0;
    }

    /** The common words of a grid. @param letters the center one first. */
    public async findCommonWords(language: Language, letters: string): Promise<string[]> {
        const result = await databaseService.query<{ word: string }>(
            `SELECT word FROM words
             WHERE game_type = 'alveo' AND language = $1 AND is_playable AND strpos(word, $2) > 0 AND word ~ $3`,
            [language, letters[0], `^[${letters}]+$`],
        );
        return result.rows.map(row => row.word);
    }

    /**
     * Schedules a grid for every day up to `today + daysAhead`, never twice the same seven letters.
     * Days already scheduled are kept, so it is safe to run again or from two instances.
     * @returns the number of days added.
     */
    public async scheduleAhead(today: string, daysAhead: number): Promise<number> {
        let added = 0;
        for (const language of LANGUAGES) {
            const { rows: scheduled } = await databaseService.query<{ day: string; letters: string; number: number }>(
                `SELECT to_char(date_key, 'YYYY-MM-DD') AS day, letters, number
                 FROM daily_hives WHERE language = $1 ORDER BY date_key`,
                [language],
            );
            const last = scheduled.at(-1);
            const first = last && last.day >= today ? addDays(last.day, 1) : today;
            const end = addDays(today, daysAhead);
            if (first > end) continue;

            const { rows } = await databaseService.query<{ word: string }>(
                `SELECT word FROM words WHERE game_type = 'alveo' AND language = $1 AND is_playable`,
                [language],
            );
            const used = new Set(scheduled.map(hive => letterSet(hive.letters)));
            let grids = findGrids(rows.map(row => row.word)).filter(grid => !used.has(letterSet(grid)));

            let number = Math.max(0, ...scheduled.map(hive => hive.number));
            for (let day = first; day <= end && grids.length; day = addDays(day, 1)) {
                const letters = grids[Math.floor(Math.random() * grids.length)]!;
                grids = grids.filter(grid => letterSet(grid) !== letterSet(letters));
                const inserted = await databaseService.query(
                    `INSERT INTO daily_hives (date_key, language, letters, number) VALUES ($1, $2, $3, $4)
                     ON CONFLICT DO NOTHING`,
                    [day, language, letters, ++number],
                );
                added += inserted.rowCount ?? 0;
            }
        }
        return added;
    }
}

export const hiveRepository = new HiveRepository();
