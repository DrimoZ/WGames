import type { Language } from "./language.type.js";

export type GameEngine = "lexiq" | "alveo" | "tandem";
export type GameStatus = "active" | "inactive" | "maintenance";
export type GameSessionStatus = "playing" | "won" | "lost" | "abandoned";

export type GameDto = {
    id: string;
    slug: string;
    displayName: string;
    description: string | null;
    engine: GameEngine;
    status: GameStatus;
    config: Record<string, unknown>;
    sortOrder: number;
};

export type GameSessionDto = {
    id: string;
    gameId: string;
    status: GameSessionStatus;
    language: Language;
    dateKey: string | null;
    startedAt: string;
    endedAt: string | null;
    score: number | null;
};