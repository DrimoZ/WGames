import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { normalizeWord } from "../src/features/game/lexiq/lexiq-engine";

/**
 * Builds the French word lists from the raw sources:
 *   npm run words:build:fr -- <Lexique383.tsv> <lexique-grammalecte-fr.txt> <Morphalou3.1_CSV.csv>
 *
 * Every 5 and 7 letter form of three lexicons is a valid guess, so a real word is never refused.
 * Their licenses do not mix, so each source gets its own file, holding only the words it adds:
 * allowed.txt (Grammalecte, MPL 2.0), allowed-morphalou.txt (Morphalou 3.1, LGPL-LR),
 * allowed-lexique.txt (Lexique 3.83, CC BY-SA 4.0). The import merges them.
 * answers.txt: the common ones that can be the word to find (Lexique 3.83, CC BY-SA 4.0).
 */

const LENGTHS = [5, 7];
/** Average of the film and book frequencies, per million words. */
const MIN_ANSWER_FREQUENCY = 3;
/** Film subtitles inflate English words ("about", "show"), books keep them honest. */
const MIN_BOOK_FREQUENCY = 1;
const ANSWER_CATEGORIES = ["NOM", "ADJ", "VER", "ADV"];
/** Grammalecte notes that keep a word out of the answers: familiar, slang, dated, rare, regional... */
const NON_ANSWER_NOTES = ["fam", "arg", "péj", "vx", "rare", "néo", "rég", "afr", "belg", "québ", "helv", "abr", "sig", "symb", "unit", "dép", "alt", "var"];

const OUT_DIR = new URL("../data/words/fr/", import.meta.url);
const LETTERS = /^\p{Ll}+$/u;

const [lexiquePath, grammalectePath, morphalouPath] = process.argv.slice(2);
if (!lexiquePath || !grammalectePath || !morphalouPath) {
    console.error("Usage: npm run words:build:fr -- <Lexique383.tsv> <lexique-grammalecte-fr.txt> <Morphalou3.1_CSV.csv>");
    process.exit(1);
}

function readTable(path: string, isRow: (cells: string[]) => boolean): string[][] {
    return readFileSync(path, "utf8")
        .split(/\r?\n/)
        .map(line => line.split("\t"))
        .filter(isRow);
}

function toGameWord(form: string): string | null {
    if (!LETTERS.test(form)) return null;
    const word = normalizeWord(form);
    return LENGTHS.includes(word.length) ? word : null;
}

const allowed = new Set<string>();
const fromMorphalou = new Set<string>();
const fromLexique = new Set<string>();
const plainUse = new Set<string>();

for (const cells of readTable(grammalectePath, cells => /^\d+$/.test(cells[0] ?? ""))) {
    const word = toGameWord(cells[2]!);
    if (!word) continue;
    allowed.add(word);
    const notes = (cells[7] ?? "").split(" ");
    if (!notes.some(note => NON_ANSWER_NOTES.includes(note))) plainUse.add(word);
}

const excluded = new Set(
    readFileSync(new URL("excluded-answers.txt", OUT_DIR), "utf8")
        .split(/\r?\n/)
        .filter(line => line && !line.startsWith("#"))
        .map(normalizeWord),
);

const [header, ...lexique] = readTable(lexiquePath, cells => cells.length > 10);
const column = (name: string) => header!.indexOf(name);
const [ORTHO, CGRAM, ISLEM, FREQ_FILMS, FREQ_BOOKS] =
    ["ortho", "cgram", "islem", "freqfilms2", "freqlivres"].map(column);

// Lexique also holds film subtitles: only the forms seen in books, or names and typos come in.
for (const cells of lexique) {
    const word = toGameWord(cells[ORTHO!]!);
    if (word && Number(cells[FREQ_BOOKS!]) > 0) fromLexique.add(word);
}

// Morphalou: "lemma;…;form;…", the lemma columns left empty on the following forms of the same lemma.
for (const line of readFileSync(morphalouPath, "utf8").split(/\r?\n/)) {
    const cells = line.split(";");
    for (const form of [cells[0], cells[9]]) {
        const word = form ? toGameWord(form) : null;
        if (word) fromMorphalou.add(word);
    }
}

const answers = new Set<string>();

for (const cells of lexique) {
    const word = toGameWord(cells[ORTHO!]!);
    if (!word || cells[ISLEM!] !== "1" || !ANSWER_CATEGORIES.includes(cells[CGRAM!]!)) continue;
    const books = Number(cells[FREQ_BOOKS!]);
    if ((Number(cells[FREQ_FILMS!]) + books) / 2 < MIN_ANSWER_FREQUENCY || books < MIN_BOOK_FREQUENCY) continue;
    if (plainUse.has(word) && !excluded.has(word)) answers.add(word);
}

for (const word of [...allowed, ...fromMorphalou, ...fromLexique, ...answers]) {
    if (!/^[A-Z]+$/.test(word)) throw new Error(`Unexpected character in "${word}".`);
}

const sorted = (words: Set<string>) => [...words].sort().join("\n") + "\n";
mkdirSync(OUT_DIR, { recursive: true });
const missingFrom = (words: Set<string>, ...known: Set<string>[]) =>
    new Set([...words].filter(word => !known.some(set => set.has(word))));
writeFileSync(new URL("allowed.txt", OUT_DIR), sorted(allowed));
writeFileSync(new URL("allowed-morphalou.txt", OUT_DIR), sorted(missingFrom(fromMorphalou, allowed)));
writeFileSync(new URL("allowed-lexique.txt", OUT_DIR), sorted(missingFrom(fromLexique, allowed, fromMorphalou)));
writeFileSync(new URL("answers.txt", OUT_DIR), sorted(answers));

for (const length of LENGTHS) {
    const count = (words: Set<string>) => [...words].filter(word => word.length === length).length;
    const all = new Set([...allowed, ...fromMorphalou, ...fromLexique]);
    console.log(`${length} letters: ${count(answers)} answers, ${count(all)} allowed`);
}
