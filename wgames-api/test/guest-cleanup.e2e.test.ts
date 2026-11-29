import "dotenv/config";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, describe, it } from "node:test";
import { databaseService } from "../src/system/database/database.service";
import { userRepository } from "../src/features/user/user.repository";

async function addUser(role: "GUEST" | "USER", ageDays: number): Promise<string> {
    const { rows } = await databaseService.query<{ id: string }>(
        `INSERT INTO users (email, display_name, password_hash, role, created_at)
         VALUES ($1, 'cleanup', '', $2, NOW() - make_interval(days => $3))
         RETURNING id`,
        [`cleanup-${randomUUID()}@example.test`, role, ageDays],
    );
    return rows[0]!.id;
}

async function addSession(userId: string, ageDays: number): Promise<void> {
    await databaseService.query(
        `INSERT INTO game_sessions (game_id, user_id, started_at, state)
         SELECT id, $1, NOW() - make_interval(days => $2), '{}'::jsonb FROM games LIMIT 1`,
        [userId, ageDays],
    );
}

async function exists(userId: string): Promise<boolean> {
    const { rows } = await databaseService.query(`SELECT 1 FROM users WHERE id = $1`, [userId]);
    return rows.length > 0;
}

before(() => databaseService.start());
after(() => databaseService.stop());

describe("inactive guests", () => {
    it("are deleted after 30 days without a game, accounts and active guests stay", async () => {
        const forgotten = await addUser("GUEST", 40);
        const longGone = await addUser("GUEST", 90);
        await addSession(longGone, 60);
        const stillPlaying = await addUser("GUEST", 90);
        await addSession(stillPlaying, 2);
        const newcomer = await addUser("GUEST", 1);
        const account = await addUser("USER", 400);

        await userRepository.deleteInactiveGuests(30);

        assert.equal(await exists(forgotten), false);
        assert.equal(await exists(longGone), false);
        assert.equal(await exists(stillPlaying), true);
        assert.equal(await exists(newcomer), true);
        assert.equal(await exists(account), true);
    });
});
