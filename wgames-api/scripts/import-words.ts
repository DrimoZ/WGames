import { readdirSync, readFileSync } from "node:fs";
import { dailyWordRepository } from "../src/features/game/lexiq/daily-word.repository";
import { parisDateKey } from "../src/features/game/paris-date.function";
import { databaseService } from "../src/system/database/database.service";

/**
 * Loads data/words/<language>/ into the words table: answers.txt, and every allowed*.txt file
 * (one per source, as their licenses do not mix). Safe to run again: existing words only get
 * their is_playable flag updated. Coming days whose word is no longer an answer get another one.
 */

const LANGUAGES = ["fr", "en"];
const DATA_DIR = new URL("../data/words/", import.meta.url);

function readWords(language: string, file: string): string[] {
    return readFileSync(new URL(`${language}/${file}`, DATA_DIR), "utf8").split(/\r?\n/).filter(Boolean);
}

await databaseService.start();

try {
    for (const language of LANGUAGES) {
        const allowed = [...new Set(
            readdirSync(new URL(`${language}/`, DATA_DIR))
                .filter(file => /^allowed.*\.txt$/.test(file))
                .flatMap(file => readWords(language, file)),
        )];
        const answers = readWords(language, "answers.txt");

        const upserted = await databaseService.query(
            `INSERT INTO words (word, length, game_type, is_playable, language)
             SELECT w, char_length(w), 'lexiq', a IS NOT NULL, $3
             FROM unnest($1::text[]) AS w
             LEFT JOIN unnest($2::text[]) AS a ON a = w
             ON CONFLICT (word, game_type, language) DO UPDATE
                SET is_playable = EXCLUDED.is_playable AND NOT words.banned
                WHERE words.is_playable IS DISTINCT FROM (EXCLUDED.is_playable AND NOT words.banned)`,
            [allowed, answers, language],
        );

        // Rows are never deleted: a word dropped from the lists may still be referenced by past games.
        const retired = await databaseService.query(
            `UPDATE words SET is_playable = false
             WHERE language = $1 AND game_type = 'lexiq' AND is_playable AND NOT (word = ANY($2::text[]))`,
            [language, answers],
        );

        console.log(
            `${language}: ${allowed.length} words, ${answers.length} answers, ` +
            `${upserted.rowCount} added or updated, ${retired.rowCount} no longer answers`,
        );
    }

    const replaced = await dailyWordRepository.replaceRetired(parisDateKey());
    if (replaced) console.log(`${replaced} scheduled days given another word`);
} finally {
    await databaseService.stop();
}
