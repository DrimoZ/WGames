import { MigrationBuilder } from "node-pg-migrate";

export const shorthands = undefined;

export async function up(pgm: MigrationBuilder): Promise<void> {
    // Every session so far was played with French words.
    pgm.addColumn("game_sessions", {
        language: {
            type: "varchar(8)",
            notNull: true,
            default: "fr",
        },
    });

    // One daily session per language: the French and English words of the day are two games.
    pgm.dropIndex("game_sessions", ["game_id", "user_id", "date_key"], { name: "uq_game_sessions_user_daily" });
    pgm.createIndex("game_sessions", ["game_id", "user_id", "date_key", "language"], {
        name: "uq_game_sessions_user_daily",
        unique: true,
        where: "date_key IS NOT NULL",
    });
}

export async function down(pgm: MigrationBuilder): Promise<void> {
    pgm.dropIndex("game_sessions", ["game_id", "user_id", "date_key", "language"], { name: "uq_game_sessions_user_daily" });
    pgm.createIndex("game_sessions", ["game_id", "user_id", "date_key"], {
        name: "uq_game_sessions_user_daily",
        unique: true,
        where: "date_key IS NOT NULL",
    });
    pgm.dropColumn("game_sessions", "language");
}
