import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { tandemMistakes } from "@wgames/shared";
import { deduce, generateGrid, helpOf } from "./tandem-engine";

const empty = (row: string) => row.padEnd(36, ".");

describe("tandem rules", () => {
    it("find three alike in a row and a mark too many on a line", () => {
        assert.deepEqual([...tandemMistakes(empty("000"))], [0, 1, 2]);
        assert.deepEqual([...tandemMistakes(empty("00100"))], [0, 1, 3, 4]);
        assert.deepEqual([...tandemMistakes(empty("001101"))], []);
    });

    it("deduce next to a pair and between two alike", () => {
        assert.equal(deduce(empty(".00.")).slice(0, 4), "1001");
        assert.equal(deduce(empty("1.1")).slice(0, 3), "101");
    });
});

describe("tandem grids", () => {
    it("have one answer reached by deduction, and only depend on the seed", () => {
        for (let day = 0; day < 100; day++) {
            const { givens, solution } = generateGrid(`day-${day}`);
            assert.match(solution, /^[01]{36}$/);
            assert.equal(tandemMistakes(solution).size, 0);
            assert.ok([...givens].every((mark, i) => mark === "." || mark === solution[i]));
            assert.equal(deduce(givens), solution);
            assert.ok(givens.replaceAll(".", "").length < 18, givens);
        }
        assert.deepEqual(generateGrid("2026-12-04"), generateGrid("2026-12-04"));
        assert.notEqual(generateGrid("2026-12-04").solution, generateGrid("2026-12-05").solution);
    });

    it("give less help as the week goes", () => {
        assert.equal(helpOf("2026-11-30"), 6);
        assert.equal(helpOf("2026-12-06"), 0);

        const count = (help: number) => generateGrid("week", help).givens.replaceAll(".", "").length;
        assert.equal(count(6), count(0) + 6);
        assert.equal(deduce(generateGrid("week", 6).givens), generateGrid("week").solution);
    });
});
