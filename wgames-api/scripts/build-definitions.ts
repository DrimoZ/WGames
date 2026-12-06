import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { normalizeWord } from "../src/features/game/lexiq/lexiq-engine";

/**
 * Looks up a short definition for every answer of both languages, one page of the Wiktionary extracts
 * of kaikki.org (Wiktextract) per word, and writes data/words/<language>/definitions.tsv:
 *   npm run words:build:definitions -- <Lexique383.tsv>
 *
 * The French ones come from the French Wiktionary (definitions in French), the English ones from the
 * English Wiktionary. The text is under CC BY-SA 4.0. Safe to run again: words already done are kept.
 * Lexique gives the accents back: answers are stored without them.
 */

const [lexiquePath] = process.argv.slice(2);
if (!lexiquePath) {
    console.error("Usage: npm run words:build:definitions -- <Lexique383.tsv>");
    process.exit(1);
}

const DATA_DIR = new URL("../data/words/", import.meta.url);
const MAX_LENGTH = 200;
const PARALLEL = 4;

type Sense = { glosses?: string[]; form_of?: unknown };
type Entry = { lang_code?: string; senses?: Sense[] };

const lines = (path: string | URL) => readFileSync(path, "utf8").split(/\r?\n/);

/** Spellings with their accents, the most read in books first. */
function spellings(): Map<string, string[]> {
    const [header, ...rows] = lines(lexiquePath!).map(line => line.split("\t"));
    const ortho = header!.indexOf("ortho");
    const lemma = header!.indexOf("lemme");
    const books = header!.indexOf("freqlivres");
    const found = new Map<string, { form: string; freq: number }[]>();
    for (const cells of rows) {
        const form = cells[ortho];
        if (!form || form !== cells[lemma]) continue;
        const word = normalizeWord(form);
        found.set(word, [...(found.get(word) ?? []), { form, freq: Number(cells[books]) }]);
    }
    return new Map([...found].map(([word, forms]) =>
        [word, [...new Set(forms.sort((a, b) => b.freq - a.freq).map(({ form }) => form))]]));
}

function shorten(text: string): string {
    const clean = text.replace(/\s+/g, " ").trim();
    if (clean.length <= MAX_LENGTH) return clean;
    return clean.slice(0, clean.lastIndexOf(" ", MAX_LENGTH - 1)).replace(/[,;:\s]+$/, "") + "…";
}

/** The first meaning that is not only a form of another word. */
function definitionOf(entries: Entry[], language: string): string | null {
    const senses = entries.filter(entry => entry.lang_code === language).flatMap(entry => entry.senses ?? []);
    const sense = senses.find(item => item.glosses?.length && !item.form_of) ?? senses.find(item => item.glosses?.length);
    // English glosses start with the topic of the sense: the last one is the meaning itself.
    const gloss = sense?.glosses?.at(-1);
    return gloss ? shorten(gloss) : null;
}

async function fetchEntries(language: string, form: string): Promise<Entry[]> {
    const site = language === "fr" ? "frwiktionary/Fran%C3%A7ais" : "dictionary/English";
    const [first, second] = [[...form][0]!, [...form].slice(0, 2).join("")];
    const url = `https://kaikki.org/${site}/meaning/${encodeURIComponent(first)}/${encodeURIComponent(second)}/${encodeURIComponent(form)}.jsonl`;
    for (let attempt = 1; attempt <= 3; attempt++) {
        try {
            const reply = await fetch(url, { headers: { "User-Agent": "wgames-word-build/1.0" } });
            if (reply.status === 404) return [];
            if (reply.ok) {
                return (await reply.text()).split("\n").filter(Boolean).map(line => JSON.parse(line) as Entry);
            }
        } catch {
            // Tried again below.
        }
        await new Promise(resolve => setTimeout(resolve, attempt * 2000));
    }
    return [];
}

async function build(language: string, accents: Map<string, string[]> | null): Promise<void> {
    const answers = lines(new URL(`${language}/answers.txt`, DATA_DIR)).filter(Boolean);
    const file = new URL(`${language}/definitions.tsv`, DATA_DIR);
    const done = new Map<string, string>(
        existsSync(file) ? lines(file).filter(Boolean).map(line => line.split("\t") as [string, string]) : [],
    );
    const todo = answers.filter(word => !done.has(word));
    let next = 0;
    let missing = 0;

    const save = () => writeFileSync(file, [...done].sort(([a], [b]) => a.localeCompare(b)).map(([word, text]) => `${word}\t${text}`).join("\n") + "\n");

    async function worker(): Promise<void> {
        while (next < todo.length) {
            const word = todo[next++]!;
            const forms = accents ? (accents.get(word) ?? [word.toLowerCase()]).slice(0, 3) : [word.toLowerCase()];
            let text: string | null = null;
            for (const form of forms) {
                text = definitionOf(await fetchEntries(language, form), language);
                if (text) break;
            }
            if (text) done.set(word, text);
            else missing++;
            if (next % 100 === 0) {
                save();
                console.log(`${language}: ${next}/${todo.length}, ${missing} without definition`);
            }
        }
    }

    await Promise.all(Array.from({ length: PARALLEL }, worker));
    save();
    console.log(`${language}: ${done.size} definitions, ${missing} words without one`);
}

await build("fr", spellings());
await build("en", null);
