import "dotenv/config";
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { fitsGrid, MAX_GRID_WORDS, MIN_GRID_WORDS } from "../src/features/game/alveo/alveo-engine";
import { hiveRepository } from "../src/features/game/alveo/hive.repository";
import { parisDateKey } from "../src/features/game/paris-date.function";
import { databaseService } from "../src/system/database/database.service";

// The words are imported and a few days scheduled before the tests run.
before(() => databaseService.start());
after(() => databaseService.stop());

describe("alveo grids of the day", () => {
    it("have seven letters without S and a fair number of common words, in both languages", async () => {
        for (const language of ["fr", "en"] as const) {
            const hive = await hiveRepository.findForDate(language, parisDateKey());
            assert.ok(hive, language);
            assert.equal(new Set(hive.letters).size, 7);
            assert.ok(!hive.letters.includes("S"));

            const { rows } = await databaseService.query<{ word: string }>(
                `SELECT word FROM words WHERE game_type = 'alveo' AND language = $1 AND is_playable`,
                [language],
            );
            const count = rows.filter(row => fitsGrid(row.word, hive.letters)).length;
            assert.ok(count >= MIN_GRID_WORDS && count <= MAX_GRID_WORDS, `${language} ${hive.letters}: ${count}`);
        }
    });

    it("are kept when scheduling runs again", async () => {
        const first = await hiveRepository.findForDate("fr", parisDateKey());
        assert.equal(await hiveRepository.scheduleAhead(parisDateKey(), 7), 0);
        assert.deepEqual(await hiveRepository.findForDate("fr", parisDateKey()), first);
    });
});
