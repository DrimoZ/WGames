import { databaseService } from "../../../system/database/database.service";

class WordRepository {

    protected constructor() {}

    /** @param word normalized, as stored: uppercase without accents. */
    public async exists(language: string, word: string): Promise<boolean> {
        const result = await databaseService.query(
            `SELECT 1 FROM words WHERE word = $1 AND game_type = 'wordle' AND language = $2`,
            [word, language],
        );
        return (result.rowCount ?? 0) > 0;
    }

    public async randomAnswer(language: string, length: number): Promise<string | null> {
        const result = await databaseService.query<{ word: string }>(
            `SELECT word FROM words
             WHERE game_type = 'wordle' AND language = $1 AND length = $2 AND is_playable
             ORDER BY random()
             LIMIT 1`,
            [language, length],
        );
        return result.rows[0]?.word ?? null;
    }

    private static _instance: WordRepository;

    public static getInstance(): WordRepository {
        if (!WordRepository._instance) {
            WordRepository._instance = new WordRepository();
        }
        return WordRepository._instance;
    }
}

export const wordRepository = WordRepository.getInstance();
