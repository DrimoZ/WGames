import { MigrationBuilder } from "node-pg-migrate";

export const shorthands = undefined;

export async function up(pgm: MigrationBuilder): Promise<void> {
    // Free and hardcore sessions have no date_key and must not be unique.
    pgm.dropConstraint("game_sessions", "uq_game_sessions_user_daily");
    pgm.createIndex("game_sessions", ["game_id", "user_id", "date_key"], {
        name: "uq_game_sessions_user_daily",
        unique: true,
        where: "date_key IS NOT NULL",
    });

    // 0006 stored the default with its quotes ('fr').
    pgm.alterColumn("words", "language", { default: "fr" });
    pgm.sql(`UPDATE words SET language = 'fr' WHERE language = '''fr'''`);

    pgm.sql(`
        UPDATE games
        SET display_name = 'Wordle — Daily (7 lettres)',
            description  = 'Plus difficile. Un mot de 7 lettres à deviner par jour.',
            config       = jsonb_set(config, '{allowReplay}', 'false'),
            updated_at   = NOW()
        WHERE slug = 'wordle-daily-7'
    `);
}

export async function down(pgm: MigrationBuilder): Promise<void> {
    pgm.dropIndex("game_sessions", ["game_id", "user_id", "date_key"], { name: "uq_game_sessions_user_daily" });
    pgm.addConstraint(
        "game_sessions",
        "uq_game_sessions_user_daily",
        "UNIQUE NULLS NOT DISTINCT (game_id, user_id, date_key)",
    );
    pgm.alterColumn("words", "language", { default: "'fr'" });
}
