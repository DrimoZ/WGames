import { MigrationBuilder } from "node-pg-migrate";

export const shorthands = undefined;

export async function up(pgm: MigrationBuilder): Promise<void> {

    // Type de jeu — identifie le moteur à utiliser
    pgm.createType("game_engine", ["wordle"]);

    // Statut d'un jeu
    pgm.createType("game_status", ["active", "inactive", "maintenance"]);

    pgm.createTable("games", {
        id: {
            type: "uuid",
            primaryKey: true,
            default: pgm.func("gen_random_uuid()"),
            notNull: true,
        },
        // Slug lisible utilisé dans les URLs : "wordle-daily-5"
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
        // Config JSONB spécifique au moteur
        // Pour wordle : { wordLength: 5, maxAttempts: 6, mode: "daily"|"free"|"hardcore", allowReplay: bool }
        config: {
            type: "jsonb",
            notNull: true,
            default: pgm.func("'{}'::jsonb"),  // pgm.func() insère la valeur brute sans l'entourer de quotes
        },
        // Ordre d'affichage dans la liste des jeux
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