import type { GameSessionStatus } from "./game.type.js";

/** A word of the day the player played, for the profile calendar. */
export type CalendarDayDto = {
    dateKey: string;
    slug: string;
    status: GameSessionStatus;
    score: number | null;
};
