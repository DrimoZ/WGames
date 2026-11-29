import type { GameSessionStatus } from "./game.type.js";

/** A past word of the day that can be played again. */
export type ArchiveEntryDto = {
    dateKey: string;
    puzzleNumber: number;
    /** The player's replay of it, null when not started. */
    status: GameSessionStatus | null;
};
