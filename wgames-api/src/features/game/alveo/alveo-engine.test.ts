import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { findGrids, fitsGrid, goalOf, isAlveoWord, pointsOf } from "./alveo-engine";

describe("alveo words", () => {
    it("are 4 letters or more, without S, with seven different letters at most", () => {
        for (const word of ["ROUE", "BALLON", "ARCHIVE"]) assert.equal(isAlveoWord(word), true, word);
        for (const word of ["ROI", "ROSE", "ÉTÉÉ", "ABCDEFGH"]) assert.equal(isAlveoWord(word), false, word);
    });

    it("must hold the center letter and nothing outside the grid", () => {
        assert.equal(fitsGrid("TRAIN", "AINORTE"), true);
        assert.equal(fitsGrid("NOTER", "AINORTE"), false);
        assert.equal(fitsGrid("TRAMER", "AINORTE"), false);
    });

    it("score 1 point at four letters, one per letter after, plus 7 with all the grid", () => {
        assert.equal(pointsOf("RATE", "AINORTE"), 1);
        assert.equal(pointsOf("TRAIN", "AINORTE"), 5);
        assert.equal(pointsOf("ORIENTA", "AINORTE"), 14);
        assert.equal(goalOf(["RATE", "TRAIN", "ORIENTA"], "AINORTE"), 5);
    });
});

describe("alveo grids", () => {
    // 20 words with an A made of the letters ABCDEFG, the first one using all seven: goal of 25.
    const words = ["ABCDEFGAAAAA", ...Array.from({ length: 19 }, (_, i) => `AA${"BCDEFG"[i % 6]}${"A".repeat(1 + Math.floor(i / 6))}`)];

    it("are left out when their goal is too small", () => {
        assert.deepEqual(findGrids(["ABCDEFG", ...words.slice(1)]), []);
    });

    it("need a word with seven letters and enough words around the center", () => {
        assert.deepEqual(findGrids(words), ["ABCDEFG"]);
        assert.deepEqual(findGrids(words.slice(1)), []);
        assert.deepEqual(findGrids(words.slice(0, 19)), []);
    });
});
