import type { GameSessionDto } from "@wgames/shared";

export type GameService = {
    readonly engine: string;

    startSession(
        gameId: string,
        userId: string,
        options?: Record<string, unknown>,
    ): Promise<GameSessionDto>;

    getSession(
        sessionId: string,
        userId: string,
    ): Promise<GameSessionDto>;

    submitAction(
        sessionId: string,
        userId: string,
        action: unknown,
    ): Promise<GameSessionDto>;

    abandonSession(
        sessionId: string,
        userId: string,
    ): Promise<void>;
};