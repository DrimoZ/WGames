import "dotenv/config";
import { spawn, spawnSync, type SpawnOptions } from "node:child_process";
import { openSync } from "node:fs";
import pg from "pg";

/**
 * End-to-end tests on their own database, so test players never land in the dev rankings.
 * Recreates `wgames_test` next to DB_LOCAL_URL, loads the words, starts an API on it and runs test/.
 * The database is left in place after the run, and the API output in e2e-api.log, to look into a failure.
 */

const PORT = 8090;
// Where test/ plays Uptime Kuma, see "status page".
const KUMA_PORT = 8091;
const sourceUrl = process.env["DB_LOCAL_URL"];
if (!sourceUrl) throw new Error("DB_LOCAL_URL is required.");
const testUrl = new URL(sourceUrl);
testUrl.pathname = "/wgames_test";

const admin = new pg.Client({ connectionString: sourceUrl });
await admin.connect();
await admin.query("DROP DATABASE IF EXISTS wgames_test WITH (FORCE)");
await admin.query("CREATE DATABASE wgames_test");
await admin.end();

const options: SpawnOptions = {
    stdio: "inherit",
    env: {
        ...process.env,
        FORCE_LOCAL: "true",
        DB_LOCAL_URL: testUrl.toString(),
        PORT: String(PORT),
        // Each test player says who it is in X-Forwarded-For, with its own rate limits.
        HTTP_TRUSTED_PROXIES: "127.0.0.1",
        API_URL: `http://127.0.0.1:${PORT}/api/v1`,
        UPTIME_URL: `http://127.0.0.1:${KUMA_PORT}`,
    },
};
const node = (...args: string[]) => spawnSync(process.execPath, ["--import", "tsx", ...args], options);

for (const step of [["scripts/import-words.ts"], ["scripts/schedule-words.ts", "7", "3"]]) {
    if (node(...step).status !== 0) process.exit(1);
}


const log = openSync("e2e-api.log", "w");
const api = spawn(process.execPath, ["--import", "tsx", "index.ts"], { ...options, stdio: ["ignore", log, log] });
let code = 1;
try {
    await waitForApi();
    code = node("--test", "test/**/*.test.ts").status ?? 1;
} finally {
    api.kill();
}
process.exit(code);

async function waitForApi(): Promise<void> {
    for (let i = 0; i < 60; i++) {
        if (api.exitCode !== null) throw new Error("The API stopped before it was ready.");
        const ok = await fetch(`http://127.0.0.1:${PORT}/api/v1/games`).then((r) => r.ok, () => false);
        if (ok) return;
        await new Promise((resolve) => setTimeout(resolve, 1000));
    }
    throw new Error("The API did not answer within a minute.");
}
