import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { isAlveoWord } from "../src/features/game/alveo/alveo-engine";
import { normalizeWord } from "../src/features/game/lexiq/lexiq-engine";

/**
 * Builds the Alveo lists of both languages, from the same sources as the other word lists:
 *   npm run words:build:alveo -- <lexique-grammalecte-fr.txt> <Lexique383.tsv> <scowl-2020.12.07/final>
 *
 * alveo-allowed.txt: every word accepted (Grammalecte, MPL 2.0; SCOWL).
 * alveo-common.txt: the ones that count towards the goal of a grid (Lexique 3.83, CC BY-SA 4.0; SCOWL).
 * A French verb only counts in the infinitive: conjugated forms are accepted, not expected.
 * Only words some grid could hold are kept. Crude words are never common.
 */

/** Per million words in books. */
const MIN_BOOK_FREQUENCY = 1;
const DATA_DIR = new URL("../data/words/", import.meta.url);

const [grammalectePath, lexiquePath, scowlDir] = process.argv.slice(2);
if (!grammalectePath || !lexiquePath || !scowlDir) {
    console.error("Usage: npm run words:build:alveo -- <lexique-grammalecte-fr.txt> <Lexique383.tsv> <scowl/final>");
    process.exit(1);
}

const lines = (path: string | URL, encoding: BufferEncoding = "utf8") => readFileSync(path, encoding).split(/\r?\n/);

/** Lowercase letters only in the source: no names, acronyms nor compounds. */
function gameWord(form: string): string | null {
    if (!/^\p{Ll}+$/u.test(form)) return null;
    const word = normalizeWord(form);
    return isAlveoWord(word) ? word : null;
}

function excluded(language: string): Set<string> {
    return new Set(["excluded-answers.txt", "alveo-excluded.txt"]
        .flatMap(file => lines(new URL(`${language}/${file}`, DATA_DIR)))
        .filter(line => line && !line.startsWith("#"))
        .map(normalizeWord));
}

function write(language: string, allowed: Set<string>, common: Set<string>): void {
    const banned = excluded(language);
    const counted = [...common].filter(word => allowed.has(word) && !banned.has(word));
    for (const [file, words] of [["alveo-allowed.txt", [...allowed]], ["alveo-common.txt", counted]] as const) {
        writeFileSync(new URL(`${language}/${file}`, DATA_DIR), [...words].sort().join("\n") + "\n");
    }
    console.log(`${language}: ${allowed.size} accepted, ${counted.length} common`);
}

function french(): void {
    const allowed = new Set<string>();
    for (const line of lines(grammalectePath!)) {
        const cells = line.split("\t");
        // "id fid form lemma ...": header lines have no number first.
        const word = /^\d+$/.test(cells[0] ?? "") ? gameWord(cells[2]!) : null;
        if (word) allowed.add(word);
    }

    const [header, ...rows] = lines(lexiquePath!).map(line => line.split("\t"));
    const ortho = header!.indexOf("ortho");
    const books = header!.indexOf("freqlivres");
    const kind = header!.indexOf("cgram");
    const lemma = header!.indexOf("lemme");
    const common = new Set<string>();
    for (const cells of rows) {
        const conjugated = /^(VER|AUX)/.test(cells[kind] ?? "") && cells[ortho] !== cells[lemma];
        const word = !conjugated && Number(cells[books]) >= MIN_BOOK_FREQUENCY ? gameWord(cells[ortho]!) : null;
        if (word) common.add(word);
    }

    write("fr", allowed, common);
}

function english(): void {
    const everyList = [...new Set(readdirSync(scowlDir!).map(file => file.replace(/\.\d+$/, "")))]
        .filter(list => list.endsWith("-words"));
    const read = (levels: number[], lists: string[]) => new Set(levels
        .flatMap(level => lists.map(list => join(scowlDir!, `${list}.${level}`)))
        .filter(existsSync)
        .flatMap(path => lines(path, "latin1"))
        .map(gameWord)
        .filter(word => word !== null));

    write("en", read([10, 20, 35, 40, 50, 55, 60, 70], everyList), read([10, 20, 35], ["english-words", "american-words"]));
}

french();
english();
