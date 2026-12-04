import type { EvaluatedGuess, LetterResult } from "@wgames/shared";

/** A hint from an earlier guess that hard mode forces the player to reuse. */
export type HardModeViolation = {
    letter: string;
    /** Set when the letter was found at this exact position. */
    position?: number;
};

/**
 * Uppercases and strips accents so "Élève" and "ELEVE" are the same word.
 */
export function normalizeWord(word: string): string {
    return word
        .trim()
        .toUpperCase()
        .replaceAll("Œ", "OE")
        .replaceAll("Æ", "AE")
        .normalize("NFD")
        .replace(/\p{M}/gu, "");
}

/**
 * Scores a guess letter by letter.
 * A letter is only marked present as many times as it remains unmatched in the target.
 */
export function evaluateGuess(target: string, guess: string): LetterResult[] {
    const answer = normalizeWord(target);
    const word = normalizeWord(guess);
    if (answer.length !== word.length) {
        throw new Error(`Guess length ${word.length} does not match target length ${answer.length}.`);
    }

    const result: LetterResult[] = Array(word.length).fill("absent");
    const unmatched = new Map<string, number>();

    for (let i = 0; i < word.length; i++) {
        if (word[i] === answer[i]) result[i] = "correct";
        else unmatched.set(answer[i]!, (unmatched.get(answer[i]!) ?? 0) + 1);
    }

    for (let i = 0; i < word.length; i++) {
        const left = unmatched.get(word[i]!) ?? 0;
        if (result[i] === "correct" || left === 0) continue;
        result[i] = "present";
        unmatched.set(word[i]!, left - 1);
    }

    return result;
}

/**
 * Checks a hard mode guess against every earlier hint: correct letters stay in place,
 * present letters are reused at least as many times as they were revealed.
 */
export function findHardModeViolation(previous: EvaluatedGuess[], guess: string): HardModeViolation | null {
    const word = normalizeWord(guess);

    for (const hint of previous) {
        const before = normalizeWord(hint.guess);
        const required = new Map<string, number>();

        for (let i = 0; i < hint.result.length; i++) {
            const letter = before[i]!;
            if (hint.result[i] === "correct" && word[i] !== letter) return { letter, position: i };
            if (hint.result[i] !== "absent") required.set(letter, (required.get(letter) ?? 0) + 1);
        }

        for (const [letter, count] of required) {
            if (word.split(letter).length - 1 < count) return { letter };
        }
    }

    return null;
}

/** How many of `answers` still fit after each guess. */
export function remainingAfter(answers: string[], guesses: { guess: string; result: LetterResult[] }[]): number[] {
    let left = answers;
    return guesses.map(({ guess, result }) => {
        left = left.filter(word => evaluateGuess(word, guess).every((state, i) => state === result[i]));
        return left.length;
    });
}
