import { MigrationBuilder } from "node-pg-migrate";

export const shorthands = undefined;

// The word game gets its own name: "Wordle" is a trademark of The New York Times.
const GAMES = [
    { slug: "daily-5", name: "Lexiq - Daily (5 letters)", description: "The classic. One 5-letter word a day, 6 guesses." },
    { slug: "free-5", name: "Lexiq - Free play (5 letters)", description: "Play as much as you like. A new word every game." },
    { slug: "hardcore-5", name: "Lexiq - Hard mode (5 letters)", description: "Every letter you find must be used again in the next guesses." },
    { slug: "daily-7", name: "Lexiq - Daily (7 letters)", description: "Harder. One 7-letter word a day." },
    { slug: "free-7", name: "Lexiq - Free play (7 letters)", description: "Harder. A new 7-letter word every game." },
];

export async function up(pgm: MigrationBuilder): Promise<void> {
    pgm.sql(`ALTER TYPE game_engine RENAME VALUE 'wordle' TO 'lexiq'`);
    pgm.sql(`ALTER TYPE word_game_type RENAME VALUE 'wordle' TO 'lexiq'`);

    for (const game of GAMES) {
        pgm.sql(`
            UPDATE games
            SET slug = 'lexiq-${game.slug}',
                display_name = '${game.name}',
                description = '${game.description}',
                updated_at = NOW()
            WHERE slug = 'wordle-${game.slug}'
        `);
    }
}

export async function down(pgm: MigrationBuilder): Promise<void> {
    pgm.sql(`ALTER TYPE game_engine RENAME VALUE 'lexiq' TO 'wordle'`);
    pgm.sql(`ALTER TYPE word_game_type RENAME VALUE 'lexiq' TO 'wordle'`);
    pgm.sql(`UPDATE games SET slug = replace(slug, 'lexiq-', 'wordle-') WHERE slug LIKE 'lexiq-%'`);
}
