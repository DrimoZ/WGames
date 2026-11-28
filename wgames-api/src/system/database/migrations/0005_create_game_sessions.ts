import { MigrationBuilder } from "node-pg-migrate";

export const shorthands = undefined;

export async function up(pgm: MigrationBuilder): Promise<void> {
    pgm.createType("game_session_status", ["playing", "won", "lost", "abandoned"]);

    pgm.createTable("game_sessions", {
        id: {
            type: "uuid",
            primaryKey: true,
            default: pgm.func("gen_random_uuid()"),
            notNull: true,
        },
        game_id: {
            type: "uuid",
            notNull: true,
            references: "games(id)",
            onDelete: "RESTRICT",
        },
        // Guests are users too, with role GUEST.
        user_id: {
            type: "uuid",
            notNull: true,
            references: "users(id)",
            onDelete: "CASCADE",
        },
        status: {
            type: "game_session_status",
            notNull: true,
            default: "playing",
        },
        // Daily modes only, e.g. "2026-06-20".
        date_key: {
            type: "varchar(10)",
            notNull: false,
            default: null,
        },
        started_at: {
            type: "timestamptz",
            notNull: true,
            default: pgm.func("NOW()"),
        },
        ended_at: {
            type: "timestamptz",
            notNull: false,
            default: null,
        },
        score: {
            type: "integer",
            notNull: false,
            default: null,
        },
    });

    // One session per user, game and date. NULLS NOT DISTINCT treats two NULL dates as equal (replaced in 0008).
    pgm.addConstraint(
        "game_sessions",
        "uq_game_sessions_user_daily",
        "UNIQUE NULLS NOT DISTINCT (game_id, user_id, date_key)",
    );

    pgm.createIndex("game_sessions", "game_id");
    pgm.createIndex("game_sessions", "user_id");
    pgm.createIndex("game_sessions", ["game_id", "date_key"]);
    pgm.createIndex("game_sessions", "status");
}

export async function down(pgm: MigrationBuilder): Promise<void> {
    pgm.dropTable("game_sessions");
    pgm.dropType("game_session_status");
}