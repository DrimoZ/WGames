import { MigrationBuilder } from "node-pg-migrate";

export const shorthands = undefined;

export async function up(pgm: MigrationBuilder): Promise<void> {
    // Migrations share one transaction, where a value added to an enum cannot be used yet: a new type can.
    pgm.sql(`ALTER TYPE game_engine RENAME TO game_engine_old`);
    pgm.sql(`CREATE TYPE game_engine AS ENUM ('lexiq', 'alveo')`);
    pgm.sql(`ALTER TABLE games ALTER COLUMN engine TYPE game_engine USING engine::text::game_engine`);
    pgm.sql(`DROP TYPE game_engine_old`);

    pgm.sql(`
        INSERT INTO games (slug, display_name, description, engine, config, sort_order)
        VALUES ('alveo-daily', 'Alveo - Daily', 'Words made of seven letters, the center one in each.',
                'alveo', '{"mode": "daily"}', 3)
        ON CONFLICT (slug) DO NOTHING
    `);
}

export async function down(pgm: MigrationBuilder): Promise<void> {
    // The enum value stays: the sessions of the game may still be there.
    pgm.sql(`UPDATE games SET status = 'maintenance' WHERE slug = 'alveo-daily'`);
}
