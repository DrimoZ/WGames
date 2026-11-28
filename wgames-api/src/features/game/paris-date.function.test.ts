import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parisDateKey } from "./paris-date.function";

describe("parisDateKey", () => {
    it("rolls over at midnight Paris time in summer (UTC+2)", () => {
        assert.equal(parisDateKey(new Date("2026-06-20T21:59:59Z")), "2026-06-20");
        assert.equal(parisDateKey(new Date("2026-06-20T22:00:00Z")), "2026-06-21");
    });

    it("rolls over at midnight Paris time in winter (UTC+1)", () => {
        assert.equal(parisDateKey(new Date("2026-12-31T22:59:59Z")), "2026-12-31");
        assert.equal(parisDateKey(new Date("2026-12-31T23:00:00Z")), "2027-01-01");
    });

    it("follows the switch to summer time", () => {
        assert.equal(parisDateKey(new Date("2026-03-28T23:30:00Z")), "2026-03-29");
    });
});
