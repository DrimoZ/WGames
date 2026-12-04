import { createHash } from "node:crypto";
import { TANDEM_LINES, TANDEM_SIZE, tandemMistakes } from "@wgames/shared";

/**
 * The grid of a day is worked out from its date: no table, the same for everyone.
 * ponytail: changing this code changes the grids to come; started games keep theirs.
 */

export type TandemGrid = { givens: string; solution: string };

const HALF = TANDEM_SIZE / 2;

/** Numbers in [0, 1[ that only depend on the seed. */
function seeded(seed: string): () => number {
    let block = createHash("sha256").update(seed).digest();
    let at = 0;
    return () => {
        if (at === block.length) {
            block = createHash("sha256").update(block).digest();
            at = 0;
        }
        const value = block.readUInt32BE(at);
        at += 4;
        return value / 2 ** 32;
    };
}

function shuffled<T>(items: T[], random: () => number): T[] {
    const out = [...items];
    for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [out[i], out[j]] = [out[j]!, out[i]!];
    }
    return out;
}

/** A full grid that follows the rules, filled cell by cell with backtracking. */
function fill(grid: string[], at: number, random: () => number): boolean {
    if (at === grid.length) return true;
    for (const mark of shuffled(["0", "1"], random)) {
        grid[at] = mark;
        if (tandemMistakes(grid.join("")).size === 0 && fill(grid, at + 1, random)) return true;
    }
    grid[at] = ".";
    return false;
}

/**
 * Fills what the three rules a player applies can tell: next to a pair, between two alike, and the
 * rest of a line once one mark is complete. @returns the grid as far as they go.
 */
export function deduce(grid: string): string {
    const cells = [...grid];
    let changed = true;
    const oppose = (i: number, mark: string) => {
        if (cells[i] !== ".") return;
        cells[i] = mark === "0" ? "1" : "0";
        changed = true;
    };
    while (changed) {
        changed = false;
        for (const line of TANDEM_LINES) {
            const at = (k: number) => cells[line[k]!]!;
            for (let k = 0; k + 1 < line.length; k++) {
                if (at(k) !== "." && at(k) === at(k + 1)) {
                    if (k > 0) oppose(line[k - 1]!, at(k));
                    if (k + 2 < line.length) oppose(line[k + 2]!, at(k));
                }
                if (k + 2 < line.length && at(k) !== "." && at(k) === at(k + 2)) oppose(line[k + 1]!, at(k));
            }
            for (const mark of ["0", "1"]) {
                if (line.filter(i => cells[i] === mark).length === HALF) line.forEach(i => oppose(i, mark));
            }
        }
    }
    return cells.join("");
}

/** Cells handed over on top of the needed ones: six on a Monday, none on a Sunday. */
export const helpOf = (dateKey: string): number => 6 - (new Date(`${dateKey}T12:00:00Z`).getUTCDay() + 6) % 7;

/**
 * The grid of a seed: as few givens as the three rules need, so there is one answer and no guessing,
 * plus `help` more to make it easier.
 */
export function generateGrid(seed: string, help = 0): TandemGrid {
    const random = seeded(seed);
    const full = new Array<string>(TANDEM_SIZE ** 2).fill(".");
    fill(full, 0, random);
    const solution = full.join("");

    const givens = [...full];
    const removed: number[] = [];
    for (const i of shuffled([...givens.keys()], random)) {
        givens[i] = ".";
        if (deduce(givens.join("")) !== solution) givens[i] = solution[i]!;
        else removed.push(i);
    }
    for (const i of removed.slice(0, help)) givens[i] = solution[i]!;
    return { givens: givens.join(""), solution };
}
