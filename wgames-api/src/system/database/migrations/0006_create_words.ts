import { MigrationBuilder } from "node-pg-migrate";

export const shorthands = undefined;

export async function up(pgm: MigrationBuilder): Promise<void> {

    // Le type de jeu qui utilise ce mot — permet d'isoler les dictionnaires par moteur
    pgm.createType("word_game_type", ["wordle"]);

    pgm.createTable("words", {
        id: {
            type: "uuid",
            primaryKey: true,
            default: pgm.func("gen_random_uuid()"),
            notNull: true,
        },
        word: {
            type: "varchar(32)",
            notNull: true,
        },
        // Longueur précalculée pour filtrage rapide sans LENGTH()
        length: {
            type: "smallint",
            notNull: true,
        },
        game_type: {
            type: "word_game_type",
            notNull: true,
        },
        // true = peut être le mot cible d'une partie
        // false = accepté comme tentative valide mais jamais cible
        is_playable: {
            type: "boolean",
            notNull: true,
            default: false,
        },
        // Langue du mot — prépare le support multilingue
        language: {
            type: "varchar(8)",
            notNull: true,
            default: "'fr'",
        },
        created_at: {
            type: "timestamptz",
            notNull: true,
            default: pgm.func("NOW()"),
        },
    });

    // Contrainte d'unicité : un mot est unique par game_type + length + language
    pgm.addConstraint(
        "words",
        "uq_words_word_game_type_language",
        "UNIQUE (word, game_type, language)",
    );

    // Index composite principal — utilisé dans 100% des requêtes de lookup
    // (game_type, language, length, is_playable) couvre tous les filtres possibles
    pgm.createIndex("words", ["game_type", "language", "length", "is_playable"], {
        name: "idx_words_lookup",
    });

    // Index pour la validation d'une tentative (existe-t-il dans le dictionnaire ?)
    pgm.createIndex("words", ["word", "game_type", "language"], {
        name: "idx_words_validation",
    });
}

export async function down(pgm: MigrationBuilder): Promise<void> {
    pgm.dropTable("words");
    pgm.dropType("word_game_type");
}