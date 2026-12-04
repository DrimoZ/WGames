import { databaseService } from "../../../system/database/database.service";

class WordRepository {
    /** @param word normalized, as stored: uppercase without accents. */
    public async exists(language: string, word: string): Promise<boolean> {
        const result = await databaseService.query(
            `SELECT 1 FROM words WHERE word = $1 AND game_type = 'lexiq' AND language = $2`,
            [word, language],
        );
        return (result.rowCount ?? 0) > 0;
    }

    /**
     * The word is never an answer again, nor a word Alveo expects. It stays a valid guess.
     * ponytail: no way back from the screen, clear `banned` in the database if it happens.
     * @returns false when the word is not in the list.
     */
    public async ban(language: string, word: string): Promise<boolean> {
        const result = await databaseService.query(
            `UPDATE words SET banned = true, is_playable = false
             WHERE word = $1 AND game_type IN ('lexiq', 'alveo') AND language = $2`,
            [word, language],
        );
        return (result.rowCount ?? 0) > 0;
    }

    public async answers(language: string, length: number): Promise<string[]> {
        const result = await databaseService.query<{ word: string }>(
            `SELECT word FROM words WHERE game_type = 'lexiq' AND language = $1 AND length = $2 AND is_playable`,
            [language, length],
        );
        return result.rows.map(row => row.word);
    }

    public async randomAnswer(language: string, length: number): Promise<string | null> {
        const result = await databaseService.query<{ word: string }>(
            `SELECT word FROM words
             WHERE game_type = 'lexiq' AND language = $1 AND length = $2 AND is_playable
             ORDER BY random()
             LIMIT 1`,
            [language, length],
        );
        return result.rows[0]?.word ?? null;
    }
}

export const wordRepository = new WordRepository();
