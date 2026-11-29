import { MigrationBuilder } from "node-pg-migrate";

export const shorthands = undefined;

// Past words of the day, played again under their own game so they count for no streak or ranking.
const GAMES = [
    {
        slug: "lexiq-archive-5",
        name: "Lexiq - Archive (5 letters)",
        description: "Play the words of the days you missed.",
        config: { wordLength: 5, maxAttempts: 6, mode: "archive", allowReplay: false },
        sortOrder: 20,
    },
    {
        slug: "lexiq-archive-7",
        name: "Lexiq - Archive (7 letters)",
        description: "Play the 7-letter words of the days you missed.",
        config: { wordLength: 7, maxAttempts: 9, mode: "archive", allowReplay: false },
        sortOrder: 21,
    },
];

export async function up(pgm: MigrationBuilder): Promise<void> {
    for (const game of GAMES) {
        pgm.sql(`
            INSERT INTO games (slug, display_name, description, engine, config, sort_order)
            VALUES ('${game.slug}', '${game.name}', '${game.description}', 'lexiq', '${JSON.stringify(game.config)}', ${game.sortOrder})
            ON CONFLICT (slug) DO NOTHING
        `);
    }
}

export async function down(pgm: MigrationBuilder): Promise<void> {
    pgm.sql(`DELETE FROM games WHERE slug IN ('lexiq-archive-5', 'lexiq-archive-7')`);
}
