import type { GameEngine, GameSessionStatus, GameStatus, Language, LetterResult } from "@wgames/shared";

export type GameRow = {
    id: string;
    slug: string;
    display_name: string;
    description: string | null;
    engine: GameEngine;
    status: GameStatus;
    config: Record<string, unknown>;
    sort_order: number;
    created_at: Date;
    updated_at: Date;
};

export type GameSessionRow = {
    id: string;
    game_id: string;
    user_id: string;        // guests are users too
    status: GameSessionStatus;
    language: Language;
    date_key: string | null;
    started_at: Date;
    ended_at: Date | null;
    score: number | null;
    state: Record<string, unknown>;
};

export type CreateGameSessionRecord = {
    gameId: string;
    userId: string;
    language: Language;
    dateKey: string | null;
    state: Record<string, unknown>;
};

export type DailyRankRow = {
    user_id: string;
    display_name: string;
    score: number;
    duration_seconds: number;
    rank: number;
    players: number;
};

export type HistoryRow = {
    id: string;
    slug: string;
    language: Language;
    status: Exclude<GameSessionStatus, "playing">;
    score: number | null;
    puzzle_number: number | null;
    answer: string | null;
    guesses: { result: LetterResult[] }[] | null;
    words: number | null;
    ended_at: Date;
};

export type ArchiveRow = {
    date_key: string;
    number: number;
    status: GameSessionStatus | null;
    score: number | null;
    answer: string | null;
    guesses: { result: LetterResult[] }[] | null;
};
