// 0007_seed_games.ts
// Seed des jeux Wordle de base — fait partie des migrations pour garantir
// que les données de référence sont toujours présentes au démarrage
import { MigrationBuilder } from "node-pg-migrate";

export const shorthands = undefined;

// Config typée pour le moteur Wordle — partagée avec le service
// (dupliquée ici pour que la migration soit autonome)
type WordleConfig = {
    wordLength: number;
    maxAttempts: number;
    mode: "daily" | "free" | "hardcore";
    allowReplay: boolean;
};

type GameSeed = {
    slug: string;
    display_name: string;
    description: string;
    engine: "wordle";
    config: WordleConfig;
    sort_order: number;
};

const WORDLE_GAMES: GameSeed[] = [
    {
        slug: "wordle-daily-5",
        display_name: "Wordle — Daily (5 lettres)",
        description: "Le classique. Un mot de 5 lettres à deviner par jour, 6 tentatives.",
        engine: "wordle",
        config: { wordLength: 5, maxAttempts: 6, mode: "daily", allowReplay: false },
        sort_order: 1,
    },
    {
        slug: "wordle-free-5",
        display_name: "Wordle — Libre (5 lettres)",
        description: "Entraînez-vous sans limite. Un nouveau mot à chaque partie.",
        engine: "wordle",
        config: { wordLength: 5, maxAttempts: 6, mode: "free", allowReplay: true },
        sort_order: 2,
    },
    {
        slug: "wordle-hardcore-5",
        display_name: "Wordle — Hardcore (5 lettres)",
        description: "Mode extrême : les lettres trouvées doivent être réutilisées et uniquement le dernier mot essayé est affiché.",
        engine: "wordle",
        config: { wordLength: 5, maxAttempts: 6, mode: "hardcore", allowReplay: false },
        sort_order: 3,
    },
    {
        slug: "wordle-daily-7",
        display_name: "Wordle — Libre (7 lettres)",
        description: "Plus difficile. Un mot de 7 lettres à deviner par jour.",
        engine: "wordle",
        config: { wordLength: 7, maxAttempts: 9, mode: "daily", allowReplay: true },
        sort_order: 10,
    },
    {
        slug: "wordle-free-7",
        display_name: "Wordle — Libre (7 lettres)",
        description: "Plus difficile. Un nouveau mot de 7 lettres à chaque partie.",
        engine: "wordle",
        config: { wordLength: 7, maxAttempts: 9, mode: "free", allowReplay: true },
        sort_order: 11,
    },
];

export async function up(pgm: MigrationBuilder): Promise<void> {
    for (const game of WORDLE_GAMES) {
        pgm.sql(`
            INSERT INTO games (slug, display_name, description, engine, config, sort_order)
            VALUES (
                '${game.slug}',
                '${game.display_name}',
                '${game.description}',
                '${game.engine}',
                '${JSON.stringify(game.config)}'::jsonb,
                ${game.sort_order}
            )
            ON CONFLICT (slug) DO NOTHING;
        `);
    }
}

export async function down(pgm: MigrationBuilder): Promise<void> {
    pgm.sql(`DELETE FROM games WHERE engine = 'wordle'`);
}