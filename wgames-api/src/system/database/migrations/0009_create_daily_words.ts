import { MigrationBuilder } from "node-pg-migrate";

export const shorthands = undefined;

export async function up(pgm: MigrationBuilder): Promise<void> {
    pgm.createTable("daily_words", {
        // Paris calendar day, the same day as game_sessions.date_key.
        date_key: {
            type: "date",
            notNull: true,
        },
        language: {
            type: "varchar(8)",
            notNull: true,
        },
        length: {
            type: "smallint",
            notNull: true,
        },
        word_id: {
            type: "uuid",
            notNull: true,
            references: "words(id)",
            onDelete: "RESTRICT",
        },
        // Grid number shown when sharing a result, 1 for the first day of the series.
        number: {
            type: "integer",
            notNull: true,
        },
    });

    pgm.addConstraint("daily_words", "pk_daily_words", "PRIMARY KEY (language, length, date_key)");
    pgm.addConstraint("daily_words", "uq_daily_words_number", "UNIQUE (language, length, number)");
    pgm.createIndex("daily_words", ["word_id"], { name: "idx_daily_words_word" });
}

export async function down(pgm: MigrationBuilder): Promise<void> {
    pgm.dropTable("daily_words");
}
