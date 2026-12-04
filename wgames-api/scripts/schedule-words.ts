import { hiveRepository } from "../src/features/game/alveo/hive.repository";
import { dailyWordRepository } from "../src/features/game/lexiq/daily-word.repository";
import { parisDateKey } from "../src/features/game/paris-date.function";
import { databaseService } from "../src/system/database/database.service";

/**
 * Schedules the word of the day further ahead than the API does on its own (30 days):
 *   npm run words:schedule -- 365
 * A second number also fills that many past days on an empty schedule, for a test database's archive.
 */

const daysAhead = Number(process.argv[2] ?? 30);
const daysBack = Number(process.argv[3] ?? 0);
if (![daysAhead, daysBack].every((days) => Number.isInteger(days) && days >= 0)) {
    console.error("Usage: npm run words:schedule -- <days ahead> [days back]");
    process.exit(1);
}
const start = new Date(Date.parse(`${parisDateKey()}T12:00:00Z`) - daysBack * 86_400_000).toISOString().slice(0, 10);

await databaseService.start();

try {
    for (const series of await dailyWordRepository.scheduleAhead(start, daysAhead + daysBack)) {
        console.log(
            `${series.language} ${series.length} letters: ${series.added} days added, ${series.unusedLeft} unused answers left`,
        );
    }
    console.log(`Alveo: ${await hiveRepository.scheduleAhead(start, daysAhead + daysBack)} grids added`);
} finally {
    await databaseService.stop();
}
