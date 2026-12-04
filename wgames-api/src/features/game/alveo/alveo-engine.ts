/**
 * Alveo: find words made of seven letters, the center one in each. Words are uppercase without
 * accents, letters may repeat. No grid holds an S, so plurals do not swell the lists.
 */

export const GRID_LETTERS = 7;
export const MIN_WORD_LENGTH = 4;
export const MAX_WORD_LENGTH = 20;
/** A grid offers this many common words with its center letter. */
export const MIN_GRID_WORDS = 20;
export const MAX_GRID_WORDS = 40;
/** Share of the common words' points that makes a day count. */
export const GOAL_SHARE = 0.25;
/** Grids outside this goal are left out, so a day does not ask five times the effort of another. */
export const MIN_GOAL = 25;
export const MAX_GOAL = 50;

const PANGRAM_BONUS = 7;

/** One bit per letter used. */
const maskOf = (word: string): number => [...word].reduce((mask, letter) => mask | (1 << (letter.charCodeAt(0) - 65)), 0);

const countBits = (mask: number): number => (mask ? 1 + countBits(mask & (mask - 1)) : 0);

/** Whether a word can be found in some grid. */
export function isAlveoWord(word: string): boolean {
    return /^[A-RT-Z]+$/.test(word)
        && word.length >= MIN_WORD_LENGTH && word.length <= MAX_WORD_LENGTH
        && countBits(maskOf(word)) <= GRID_LETTERS;
}

/** @param letters the grid, center letter first. */
export function fitsGrid(word: string, letters: string): boolean {
    return word.length >= MIN_WORD_LENGTH && word.includes(letters[0]!) && (maskOf(word) & ~maskOf(letters)) === 0;
}

/** Four letters: 1 point. Longer: one per letter, plus a bonus for using all seven. */
export function pointsOf(word: string, letters: string): number {
    const base = word.length === MIN_WORD_LENGTH ? 1 : word.length;
    return countBits(maskOf(word)) === countBits(maskOf(letters)) ? base + PANGRAM_BONUS : base;
}

/** Points that make the day count, from the common words of the grid. */
export function goalOf(commonWords: string[], letters: string): number {
    const total = commonWords.reduce((sum, word) => sum + pointsOf(word, letters), 0);
    return Math.ceil(total * GOAL_SHARE);
}

/**
 * Every playable grid of a list of common words: seven letters that make at least one of them, and a
 * center letter that leaves MIN_GRID_WORDS to MAX_GRID_WORDS words and a goal of MIN_GOAL to MAX_GOAL.
 * @returns the letters, center first then in alphabetical order.
 */
export function findGrids(commonWords: string[]): string[] {
    const byMask = new Map<number, string[]>();
    for (const word of commonWords.filter(isAlveoWord)) {
        const mask = maskOf(word);
        if (!byMask.has(mask)) byMask.set(mask, []);
        byMask.get(mask)!.push(word);
    }

    const grids: string[] = [];
    for (const mask of byMask.keys()) {
        if (countBits(mask) !== GRID_LETTERS) continue;
        const letters = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"].filter(letter => mask & maskOf(letter));
        for (const center of letters) {
            const words: string[] = [];
            // Every subset of the seven letters.
            for (let sub = mask; sub; sub = (sub - 1) & mask) {
                if (sub & maskOf(center)) words.push(...byMask.get(sub) ?? []);
            }
            if (words.length < MIN_GRID_WORDS || words.length > MAX_GRID_WORDS) continue;

            const grid = center + letters.filter(letter => letter !== center).join("");
            const goal = goalOf(words, grid);
            if (goal >= MIN_GOAL && goal <= MAX_GOAL) grids.push(grid);
        }
    }
    return grids;
}
