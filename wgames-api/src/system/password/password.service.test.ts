import assert from "node:assert/strict";
import { describe, it } from "node:test";

process.env["JWT_SECRET"] ??= "test-secret-that-is-at-least-32-characters-long";
const { passwordService } = await import("./password.service");

describe("passwordService", () => {
    it("checks an unknown account with the same cost as a real hash", async () => {
        const real = await passwordService.hashPassword("Correct-Horse-9");
        // scrypt$cost$blockSize$parallelization$keylen: what makes a check slow.
        assert.deepEqual(passwordService.dummyHash().split("$").slice(0, 5), real.split("$").slice(0, 5));
    });

    it("never accepts a password against the dummy hash", async () => {
        assert.equal(await passwordService.dummyVerify(), false);
    });

    it("accepts the right password and refuses another one", async () => {
        const hash = await passwordService.hashPassword("Correct-Horse-9");
        assert.equal(await passwordService.verifyPassword("Correct-Horse-9", hash), true);
        assert.equal(await passwordService.verifyPassword("Wrong-Horse-9999", hash), false);
    });
});
