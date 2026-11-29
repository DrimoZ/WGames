import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { normalizeWord } from "../src/features/game/lexiq/lexiq-engine";

/**
 * Builds the English word lists from SCOWL (http://wordlist.aspell.net/):
 *   npm run words:build:en -- <scowl-2020.12.07/final>
 *
 * allowed.txt: every 5 and 7 letter word up to level 80, in every spelling (American, British, Canadian,
 * Australian and their variants): a real word typed as a guess must never be refused.
 * answers.txt: the common ones (levels 10 to 35, American and common spellings) that are not an inflected form.
 */

const LENGTHS = [5, 7];
// Level 95 is left out: mostly typos and dialect spellings nobody would type.
const LEVELS = [10, 20, 35, 40, 50, 55, 60, 70, 80];
const MAX_ANSWER_LEVEL = 35;
const ANSWER_LISTS = ["english-words", "american-words"];

const OUT_DIR = new URL("../data/words/en/", import.meta.url);

const [finalDir] = process.argv.slice(2);
if (!finalDir) {
    console.error("Usage: npm run words:build:en -- <scowl/final>");
    process.exit(1);
}

/** Every word list of every spelling, the abbreviations, names and contractions left out. */
const WORD_LISTS = [...new Set(readdirSync(finalDir).map(file => file.replace(/\.\d+$/, "")))]
    .filter(list => list.endsWith("-words"));

function readLevel(level: number, lists = WORD_LISTS): string[] {
    return lists.map(list => join(finalDir!, `${list}.${level}`))
        .filter(existsSync)
        .flatMap(path => readFileSync(path, "latin1").split(/\r?\n/));
}

/** Everyday words of any length, to recognize a base form. Not the big levels: a rare word there would pass for the base of a real answer. */
const known = new Set(LEVELS.filter(level => level <= 70).flatMap(level => readLevel(level, ANSWER_LISTS)));

const allowed = new Set<string>();
const common = new Set<string>();

for (const level of LEVELS) {
    // Lowercase a-z only: no proper nouns, contractions or accented loanwords.
    const isGameWord = (word: string) => /^[a-z]+$/.test(word) && LENGTHS.includes(word.length);
    for (const word of readLevel(level).filter(isGameWord)) allowed.add(word);
    if (level <= MAX_ANSWER_LEVEL) {
        for (const word of readLevel(level, ANSWER_LISTS).filter(isGameWord)) common.add(word);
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
