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
        // Toujours un user — authentifié réel (USER/ADMIN) ou guest (GUEST)
        // Un guest est simplement un user avec role=GUEST créé automatiquement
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
        // Pour les modes daily uniquement : "2026-06-20"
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

    // Un user ne peut avoir qu'une session par jeu+date (daily)
    // NULLS NOT DISTINCT : deux NULL sont considérés égaux → pas de double session free non plus par défaut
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