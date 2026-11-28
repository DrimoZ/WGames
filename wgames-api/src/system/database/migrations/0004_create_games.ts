import { MigrationBuilder } from "node-pg-migrate";

export const shorthands = undefined;

export async function up(pgm: MigrationBuilder): Promise<void> {

    pgm.createType("game_engine", ["wordle"]);

    pgm.createType("game_status", ["active", "inactive", "maintenance"]);

    pgm.createTable("games", {
        id: {
            type: "uuid",
            primaryKey: true,
            default: pgm.func("gen_random_uuid()"),
            notNull: true,
        },
        // Used in URLs, e.g. "wordle-daily-5".
        slug: {
            type: "varchar(64)",
            notNull: true,
            unique: true,
        },
        display_name: {
            type: "varchar(128)",
            notNull: true,
        },
        description: {
            type: "text",
            notNull: false,
            default: null,
        },
        engine: {
            type: "game_engine",
            notNull: true,
        },
        status: {
            type: "game_status",
            notNull: true,
            default: "active",
        },
        // Engine specific, for wordle: { wordLength, maxAttempts, mode: "daily"|"free"|"hardcore", allowReplay }
        config: {
            type: "jsonb",
            notNull: true,
            default: pgm.func("'{}'::jsonb"),  // pgm.func() inserts the value raw, without extra quotes
        },
        sort_order: {
            type: "integer",
            notNull: true,
            default: 0,
        },
        created_at: {
            type: "timestamptz",
            notNull: true,
            default: pgm.func("NOW()"),
        },
        updated_at: {
            type: "timestamptz",
            notNull: true,
            default: pgm.func("NOW()"),
        },
    });

    pgm.createIndex("games", "slug");
    pgm.createIndex("games", "engine");
    pgm.createIndex("games", "status");
}

export async function down(pgm: MigrationBuilder): Promise<void> {
    pgm.dropTable("games");
    pgm.dropType("game_status");
    pgm.dropType("game_engine");
}