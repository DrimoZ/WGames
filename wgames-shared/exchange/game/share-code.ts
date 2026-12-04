import { isLanguage, type Language } from './language.type.js';
import { isSkin, type Skin } from './skin.type.js';

/** One row per guess: 0 not in the word, 1 wrong spot, 2 right spot. Never the letters. */
export type SharedResult = {
    /** Grid number of the daily word, null in free modes. */
    number: number | null;
    language: Language;
    grid: number[][];
    skin?: Skin;
};

/** Characters of a row: its marks read as one base 3 number, written in base 36. */
const widthOf = (wordLength: number) => Math.ceil((wordLength * Math.log(3)) / Math.log(36));

/** The end of a share link: "<number or 0>-<language>-<rows>[-<skin>]", for example "42-fr-2w74". */
export function encodeShareCode({ number, language, grid, skin }: SharedResult): string {
    const rows = grid.map(row => parseInt(row.join(''), 3).toString(36).padStart(widthOf(row.length), '0'));
    return [number ?? 0, language, rows.join(''), ...(skin ? [skin] : [])].join('-');
}

/** @returns null for anything that is not 1 to 10 rows of `wordLength` marks. An unknown skin is dropped. */
export function decodeShareCode(code: string, wordLength: number): SharedResult | null {
    const match = /^(\d{1,6})-([a-z]{2})-([0-9a-z]{1,40})(?:-([a-z]{1,16}))?$/.exec(code);
    if (!match || !isLanguage(match[2])) return null;

    const [, number, language, rows, skin] = match;
    const width = widthOf(wordLength);
    if (rows!.length % width !== 0 || rows!.length / width > 10) return null;

    const values = rows!.match(new RegExp(`.{${width}}`, 'g'))!.map(row => parseInt(row, 36));
    if (values.some(value => value >= 3 ** wordLength)) return null;

    return {
        number: Number(number) || null,
        language: language as Language,
        grid: values.map(value => [...value.toString(3).padStart(wordLength, '0')].map(Number)),
        ...(isSkin(skin) ? { skin } : {}),
    };
}
