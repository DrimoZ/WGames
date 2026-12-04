import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { decodeShareCode, encodeShareCode, type SharedResult } from "@wgames/shared";

describe("share codes", () => {
    it("give back the result they were made from", () => {
        const results: SharedResult[] = [
            { number: 42, language: "fr", grid: [[0, 0, 1, 0, 2], [2, 2, 2, 2, 2]] },
            { number: null, language: "en", grid: Array.from({ length: 9 }, () => [2, 1, 0, 2, 1, 0, 2]), skin: "stamp" },
        ];
        for (const result of results) {
            assert.deepEqual(decodeShareCode(encodeShareCode(result), result.grid[0]!.length), result);
        }
    });

    it("refuse what is not a grid of the game", () => {
        for (const code of ["", "42-fr", "42-xx-2w", "42-fr-2", "42-fr-zz", `1-fr-${"00".repeat(11)}`, "1-fr-<script>"]) {
            assert.equal(decodeShareCode(code, 5), null, code);
        }
    });
});
