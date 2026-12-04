/** A word of the day not past yet, as administrators see it. */
export type ScheduledWordDto = {
    dateKey: string;
    length: number;
    puzzleNumber: number;
    word: string;
};
