import "dotenv/config";
import assert from "node:assert/strict";
import { after, describe, it } from "node:test";
import pg from "pg";
import { migrationService } from "../src/system/database/migration.service";

// node-pg-migrate's advisory lock id.
const MIGRATION_LOCK = "7241865325823964";

const otherProcess = new pg.Client({ connectionString: process.env["DB_LOCAL_URL"] });

after(() => otherProcess.end());

describe("migrations", () => {
    it("wait for another process to release the lock instead of failing", async () => {
        await otherProcess.connect();
        await otherProcess.query(`SELECT pg_advisory_lock(${MIGRATION_LOCK})`);

        let finished = false;
        const run = migrationService.migrateUp().then(() => (finished = true));

        await new Promise((resolve) => setTimeout(resolve, 2_500));
        assert.equal(finished, false);

        await otherProcess.query(`SELECT pg_advisory_unlock(${MIGRATION_LOCK})`);
        await run;
        assert.equal(finished, true);
    });
});
