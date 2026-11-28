import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { normalizeWord } from "../src/features/game/wordle/wordle-engine";

/**
 * Builds the English word lists from SCOWL (http://wordlist.aspell.net/):
 *   npm run words:build:en -- <scowl-2020.12.07/final>
 *
 * allowed.txt: every 5 and 7 letter word up to the uncommon level 70.
 * answers.txt: the common ones (levels 10 to 35) that are not an inflected form.
 */

const LENGTHS = [5, 7];
const LEVELS = [10, 20, 35, 40, 50, 55, 60, 70];
const MAX_ANSWER_LEVEL = 35;
const LISTS = ["english-words", "american-words"];

const OUT_DIR = new URL("../data/words/en/", import.meta.url);

const [finalDir] = process.argv.slice(2);
if (!finalDir) {
    console.error("Usage: npm run words:build:en -- <scowl/final>");
    process.exit(1);
}

function readLevel(level: number): string[] {
    return LISTS.map(list => join(finalDir!, `${list}.${level}`))
        .filter(existsSync)
        .flatMap(path => readFileSync(path, "latin1").split(/\r?\n/));
}

/** Any word of the levels used, to recognize a base form even when it is shorter than 5 letters. */
const known = new Set(LEVELS.flatMap(readLevel));

const allowed = new Set<string>();
const common = new Set<string>();

for (const level of LEVELS) {
    // Lowercase a-z only: no proper nouns, contractions or accented loanwords.
    for (const word of readLevel(level).filter(word => /^[a-z]+$/.test(word) && LENGTHS.includes(word.length))) {
        allowed.add(word);
        if (level <= MAX_ANSWER_LEVEL) common.add(word);
    }
}

/** Plurals, third person, past tense and -ing forms of a word the list already has. */
function isInflection(word: string): boolean {
    const has = (stem: string) => stem.length > 1 && known.has(stem);
    const undouble = (stem: string) => /(.)\1$/.test(stem) && has(stem.slice(0, -1));

    if (word.endsWith("ies") && has(word.slice(0, -3) + "y")) return true;
    if (word.endsWith("es") && has(word.slice(0, -2))) return true;
    if (word.endsWith("s") && !word.endsWith("ss") && has(word.slice(0, -1))) return true;
    if (word.endsWith("ied") && has(word.slice(0, -3) + "y")) return true;
    if (word.endsWith("ed")) {
        const stem = word.slice(0, -2);
        if (has(stem) || has(stem + "e") || undouble(stem)) return true;
    }
    if (word.endsWith("ing")) {
        const stem = word.slice(0, -3);
        if (has(stem) || has(stem + "e") || undouble(stem)) return true;
    }
    // Comparatives and superlatives. A plain "-er" is left alone, it also makes nouns (sweeper, dancer).
    if (word.endsWith("ier") || word.endsWith("iest")) {
        const stem = word.replace(/iest$|ier$/, "");
        if (has(stem + "y") || has(stem + "ey")) return true;
    }
    if (word.endsWith("est")) {
        // At least 4 letters, or "forest" and "honest" would go with "for" and "hon".
        const stem = word.slice(0, -3);
        if ((stem.length >= 4 && (has(stem) || has(stem + "e"))) || undouble(stem)) return true;
    }
    return false;
}

const excluded = new Set(
    readFileSync(new URL("excluded-answers.txt", OUT_DIR), "utf8")
        .split(/\r?\n/)
        .filter(line => line && !line.startsWith("#")),
);

const answers = [...common].filter(word => !isInflection(word) && !excluded.has(word));

const sorted = (words: Iterable<string>) => [...words].map(normalizeWord).sort().join("\n") + "\n";
mkdirSync(OUT_DIR, { recursive: true });
writeFileSync(new URL("allowed.txt", OUT_DIR), sorted(allowed));
writeFileSync(new URL("answers.txt", OUT_DIR), sorted(answers));

for (const length of LENGTHS) {
    const count = (words: Iterable<string>) => [...words].filter(word => word.length === length).length;
    console.log(`${length} letters: ${count(answers)} answers, ${count(allowed)} allowed`);
}
