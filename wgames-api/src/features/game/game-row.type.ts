import type { GameEngine, GameSessionStatus, GameStatus } from "@wgames/shared";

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
    user_id: string;        // NOT NULL — toujours un user (réel ou GUEST)
    status: GameSessionStatus;
    date_key: string | null;
    started_at: Date;
    ended_at: Date | null;
    score: number | null;
};

export type CreateGameSessionRecord = {
    gameId: string;
    userId: string;         // string simple — plus de PlayerIdentity
    dateKey: string | null;
};