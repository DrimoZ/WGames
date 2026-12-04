import { MigrationBuilder } from "node-pg-migrate";

export const shorthands = undefined;

export async function up(pgm: MigrationBuilder): Promise<void> {
    // The type is recreated, as in 0022: migrations share one transaction.
    pgm.sql(`ALTER TYPE game_engine RENAME TO game_engine_old`);
    pgm.sql(`CREATE TYPE game_engine AS ENUM ('lexiq', 'alveo', 'tandem')`);
    pgm.sql(`ALTER TABLE games ALTER COLUMN engine TYPE game_engine USING engine::text::game_engine`);
    pgm.sql(`DROP TYPE game_engine_old`);

    // No words: one grid for every language.
    pgm.sql(`
        INSERT INTO games (slug, display_name, description, engine, config, sort_order)
        VALUES ('tandem-daily', 'Tandem - Daily', 'A grid of two marks to fill by deduction.',
                'tandem', '{"mode": "daily", "anyLanguage": true}', 4)
        ON CONFLICT (slug) DO NOTHING
    `);
}

export async function down(pgm: MigrationBuilder): Promise<void> {
    pgm.sql(`UPDATE games SET status = 'maintenance' WHERE slug = 'tandem-daily'`);
}
