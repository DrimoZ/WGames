export type WordleMode = "daily" | "free" | "hardcore";

export type WordleConfig = {
    wordLength: number;
    maxAttempts: number;
    mode: WordleMode;
    allowReplay: boolean;  // false pour daily, true pour free/hardcore
};

export function isWordleConfig(value: unknown): value is WordleConfig {
    if (typeof value !== "object" || value === null) return false;
    const v = value as Record<string, unknown>;
    return (
        typeof v["wordLength"] === "number" && v["wordLength"] >= 3 && v["wordLength"] <= 10 &&
        typeof v["maxAttempts"] === "number" && v["maxAttempts"] >= 1 &&
        typeof v["mode"] === "string" && ["daily", "free", "hardcore"].includes(v["mode"] as string) &&
        typeof v["allowReplay"] === "boolean"
    );
}