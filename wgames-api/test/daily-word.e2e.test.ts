import "dotenv/config";
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { databaseService } from "../src/system/database/database.service";
import { dailyWordRepository } from "../src/features/game/lexiq/daily-word.repository";

// A made up language: the other tests never see these words.
const LANGUAGE = "zz";

async function addWord(word: string, isPlayable: boolean): Promise<string> {
    const { rows } = await databaseService.query<{ id: string }>(
        `INSERT INTO words (word, length, game_type, is_playable, language)
         VALUES ($1, 5, 'lexiq', $2, $3) RETURNING id`,
        [word, isPlayable, LANGUAGE],
    );
    return rows[0]!.id;
}

async function schedule(day: string, wordId: string, number: number): Promise<void> {
    await databaseService.query(
        `INSERT INTO daily_words (date_key, language, length, word_id, number) VALUES ($1, $2, 5, $3, $4)`,
        [day, LANGUAGE, wordId, number],
    );
}

before(() => databaseService.start());
after(() => databaseService.stop());

describe("words that stopped being answers", () => {
    it("are replaced on the coming days only", async () => {
        const today = "2030-01-01";
        await schedule(today, await addWord("ZZAAA", false), 1);
        await schedule("2030-01-02", await addWord("ZZBBB", false), 2);
        await addWord("ZZCCC", true);

        await dailyWordRepository.replaceRetired(today);

        assert.equal((await dailyWordRepository.findForDate(LANGUAGE, 5, today))?.word, "ZZAAA");
        assert.deepEqual(await dailyWordRepository.findForDate(LANGUAGE, 5, "2030-01-02"), { word: "ZZCCC", number: 2 });
    });
});
