/** archive: a past word of the day, played again without counting for streaks or rankings. */
export type LexiqMode = "daily" | "free" | "hardcore" | "archive";

export type LexiqConfig = {
    wordLength: number;
    maxAttempts: number;
    mode: LexiqMode;
    allowReplay: boolean;
};

export function isLexiqConfig(value: unknown): value is LexiqConfig {
    if (typeof value !== "object" || value === null) return false;
    const v = value as Record<string, unknown>;
    return (
        typeof v["wordLength"] === "number" && v["wordLength"] >= 3 && v["wordLength"] <= 10 &&
        typeof v["maxAttempts"] === "number" && v["maxAttempts"] >= 1 &&
        typeof v["mode"] === "string" && ["daily", "free", "hardcore", "archive"].includes(v["mode"] as string) &&
        typeof v["allowReplay"] === "boolean"
    );
}