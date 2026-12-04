import type { GameSessionDto } from "./game.type.js";

/**
 * Tandem: fill a grid with two marks, never three alike in a row, as many of each on every line.
 * A grid is a string, row after row: "0" and "1" for the marks, "." for an empty cell.
 */
export const TANDEM_SIZE = 6;

/** A grid of Tandem as the player sees it. */
export type TandemSessionDto = GameSessionDto & {
    puzzleNumber: number;
    /** The cells given at the start. */
    givens: string;
    /** Only sent once the grid is over. */
    solution: string | null;
};

/** Where the player stands on today's grid. */
export type TodayTandemDto = {
    puzzleNumber: number;
    /** null when not started. */
    status: GameSessionDto["status"] | null;
    /** Time taken, once solved. */
    seconds: number | null;
};

/** The cell indexes of every row and column. */
export const TANDEM_LINES: readonly number[][] = Array.from({ length: TANDEM_SIZE }, (_, i) => [
    Array.from({ length: TANDEM_SIZE }, (_, j) => i * TANDEM_SIZE + j),
    Array.from({ length: TANDEM_SIZE }, (_, j) => j * TANDEM_SIZE + i),
]).flat();

/** The cells that break a rule: three alike in a row, or too many of a mark on a line. */
export function tandemMistakes(grid: string): Set<number> {
    const wrong = new Set<number>();
    for (const line of TANDEM_LINES) {
        for (let k = 0; k + 2 < line.length; k++) {
            const three = line.slice(k, k + 3);
            const first = grid[three[0]!];
            if (first !== "." && three.every(i => grid[i] === first)) three.forEach(i => wrong.add(i));
        }
        for (const mark of ["0", "1"]) {
            const marked = line.filter(i => grid[i] === mark);
            if (marked.length > TANDEM_SIZE / 2) marked.forEach(i => wrong.add(i));
        }
    }
    return wrong;
}
