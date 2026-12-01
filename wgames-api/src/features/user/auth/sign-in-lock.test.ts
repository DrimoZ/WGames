import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { MAX_FAILURES, SignInLock, WINDOW_MS } from "./sign-in-lock";

describe("SignInLock", () => {
    it("locks an email after 10 failures, for 15 minutes", () => {
        let now = 0;
        const lock = new SignInLock(() => now);
        for (let i = 1; i < MAX_FAILURES; i++) lock.fail("a@b.c");
        assert.equal(lock.isLocked("a@b.c"), false);
        lock.fail("a@b.c");
        assert.equal(lock.isLocked("a@b.c"), true);
        assert.equal(lock.isLocked("other@b.c"), false);

        now = WINDOW_MS;
        assert.equal(lock.isLocked("a@b.c"), false);
    });

    it("forgets failures older than the window, and after a success", () => {
        let now = 0;
        const lock = new SignInLock(() => now);
        for (let i = 1; i < MAX_FAILURES; i++) lock.fail("a@b.c");
        now = WINDOW_MS;
        lock.fail("a@b.c");
        assert.equal(lock.isLocked("a@b.c"), false);

        for (let i = 1; i < MAX_FAILURES; i++) lock.fail("x@b.c");
        lock.clear("x@b.c");
        lock.fail("x@b.c");
        assert.equal(lock.isLocked("x@b.c"), false);
    });
});
