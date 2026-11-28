import { MigrationBuilder } from "node-pg-migrate";

export const shorthands = undefined;

export async function up(pgm: MigrationBuilder): Promise<void> {

    // One dictionary per engine.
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
        // Stored so lookups can filter without LENGTH().
        length: {
            type: "smallint",
            notNull: true,
        },
        game_type: {
            type: "word_game_type",
            notNull: true,
        },
        // false: accepted as a guess but never picked as the answer.
        is_playable: {
            type: "boolean",
            notNull: true,
            default: false,
        },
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

    pgm.addConstraint(
        "words",
        "uq_words_word_game_type_language",
        "UNIQUE (word, game_type, language)",
    );

    pgm.createIndex("words", ["game_type", "language", "length", "is_playable"], {
        name: "idx_words_lookup",
    });

    // Guess validation: is the word in the dictionary?
    pgm.createIndex("words", ["word", "game_type", "language"], {
        name: "idx_words_validation",
    });
}

export async function down(pgm: MigrationBuilder): Promise<void> {
    pgm.dropTable("words");
    pgm.dropType("word_game_type");
}