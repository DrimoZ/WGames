import { dailyWordRepository } from "../src/features/game/wordle/daily-word.repository";
import { parisDateKey } from "../src/features/game/paris-date.function";
import { databaseService } from "../src/system/database/database.service";

/**
 * Schedules the word of the day further ahead than the API does on its own (30 days):
 *   npm run words:schedule -- 365
 */

const daysAhead = Number(process.argv[2] ?? 30);
if (!Number.isInteger(daysAhead) || daysAhead < 0) {
    console.error("Usage: npm run words:schedule -- <days ahead>");
    process.exit(1);
}

await databaseService.start();

try {
    for (const series of await dailyWordRepository.scheduleAhead(parisDateKey(), daysAhead)) {
        console.log(
            `${series.language} ${series.length} letters: ${series.added} days added, ${series.unusedLeft} unused answers left`,
        );
    }
} finally {
    await databaseService.stop();
}
