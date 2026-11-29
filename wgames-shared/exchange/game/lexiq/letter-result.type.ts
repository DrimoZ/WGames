export type LetterResult = "correct" | "present" | "absent";

export type EvaluatedGuess = {
    guess: string;
    result: LetterResult[];
};
