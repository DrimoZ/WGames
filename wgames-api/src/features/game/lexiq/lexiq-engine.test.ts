import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { evaluateGuess, findHardModeViolation, normalizeWord, remainingAfter } from "./lexiq-engine";

describe("normalizeWord", () => {
    it("uppercases, trims and strips accents", () => {
        assert.equal(normalizeWord(" élève "), "ELEVE");
        assert.equal(normalizeWord("ça"), "CA");
    });

    it("splits ligatures", () => {
        assert.equal(normalizeWord("cœur"), "COEUR");
        assert.equal(normalizeWord("Lætitia"), "LAETITIA");
    });
});

describe("evaluateGuess", () => {
    it("marks every letter of the right word as correct", () => {
        assert.deepEqual(evaluateGuess("LIVRE", "livre"), Array(5).fill("correct"));
    });

    it("marks letters missing from the target as absent", () => {
        assert.deepEqual(evaluateGuess("LIVRE", "ABCDF"), Array(5).fill("absent"));
    });

    it("scores misplaced letters as present", () => {
        assert.deepEqual(evaluateGuess("LIVRE", "VOILE"), ["present", "absent", "present", "present", "correct"]);
    });

    it("does not mark a doubled guess letter present when the target has it once", () => {
        assert.deepEqual(evaluateGuess("LIVRE", "LEVRE"), ["correct", "absent", "correct", "correct", "correct"]);
    });

    it("marks a doubled misplaced letter present only once when the target has it once", () => {
        assert.deepEqual(evaluateGuess("LIVRE", "ÉVEIL"), ["present", "present", "absent", "present", "present"]);
    });

    it("marks a letter present as many times as it is left unmatched", () => {
        assert.deepEqual(evaluateGuess("SALLE", "LILAS"), ["present", "absent", "correct", "present", "present"]);
        assert.deepEqual(evaluateGuess("ALLER", "LLLLL"), ["absent", "correct", "correct", "absent", "absent"]);
    });

    it("ignores accents on both sides", () => {
        assert.deepEqual(evaluateGuess("élève", "ELEVE"), Array(5).fill("correct"));
    });

    it("rejects a guess of the wrong length", () => {
        assert.throws(() => evaluateGuess("LIVRE", "LIVRES"));
    });
});

describe("findHardModeViolation", () => {
    const voile = { guess: "VOILE", result: evaluateGuess("LIVRE", "VOILE") };

    it("accepts any first guess", () => {
        assert.equal(findHardModeViolation([], "ZZZZZ"), null);
    });

    it("accepts a guess that reuses every hint", () => {
        assert.equal(findHardModeViolation([voile], "livre"), null);
    });

    it("requires correct letters to stay in place", () => {
        assert.deepEqual(findHardModeViolation([voile], "ELVIR"), { letter: "E", position: 4 });
    });

    it("requires present letters to be reused", () => {
        assert.deepEqual(findHardModeViolation([voile], "LIBRE"), { letter: "V" });
    });

    it("counts a revealed letter as many times as it was revealed", () => {
        const lilas = { guess: "LILAS", result: evaluateGuess("SALLE", "LILAS") };
        assert.deepEqual(findHardModeViolation([lilas], "SALUE"), { letter: "L" });
        assert.equal(findHardModeViolation([lilas], "SALLE"), null);
    });
});

describe("remaining words", () => {
    it("are the answers that would have given the same colors", () => {
        const answers = ["CHIEN", "CHIEF", "LIGNE", "PIANO"];
        const guess = (word: string) => ({ guess: word, result: evaluateGuess("CHIEN", word) });
        assert.deepEqual(remainingAfter(answers, [guess("CHIOT"), guess("CHIEN")]), [2, 1]);
    });
});
