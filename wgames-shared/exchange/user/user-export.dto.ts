import type { GameSessionStatus } from '../game/game.type.js';
import type { LetterResult } from '../game/lexiq/letter-result.type.js';
import type { UserDto } from './user.dto.js';

/** Everything WGames keeps about a player, for the right of access and portability. */
export type UserExportDto = {
    exportedAt: string;
    account: UserDto & { lastSeenAt: string };
    games: {
        game: string;
        language: string;
        /** The day of a daily or archive word, null for practice. */
        dateKey: string | null;
        status: GameSessionStatus;
        score: number | null;
        startedAt: string;
        endedAt: string | null;
        /** Hidden while the game is still being played. */
        answer: string | null;
        guesses: { guess: string; result: LetterResult[] }[];
    }[];
};
