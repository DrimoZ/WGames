import { existsSync, readFileSync } from "node:fs";

/** Where the lists are, from this folder. */
const DATA_DIR = new URL("../../../../data/words/", import.meta.url);

const loaded = new Map<string, Map<string, string>>();

/**
 * A short definition of an answer, from the Wiktionary (CC BY-SA 4.0), or null when there is none.
 * @param word uppercase without accents, as stored.
 */
export function definitionOf(language: string, word: string): string | null {
    if (!loaded.has(language)) {
        const file = new URL(`${language}/definitions.tsv`, DATA_DIR);
        const lines = existsSync(file) ? readFileSync(file, "utf8").split("\n").filter(Boolean) : [];
        loaded.set(language, new Map(lines.map(line => line.split("\t") as [string, string])));
    }
    return loaded.get(language)!.get(word) ?? null;
}
