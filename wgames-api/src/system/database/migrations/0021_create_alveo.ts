import { MigrationBuilder } from "node-pg-migrate";

export const shorthands = undefined;

// Alveo has its own dictionary and one grid of seven letters a day per language.
export async function up(pgm: MigrationBuilder): Promise<void> {
    pgm.addTypeValue("word_game_type", "alveo", { ifNotExists: true });

    pgm.createTable("daily_hives", {
        // Paris calendar day.
        date_key: { type: "date", notNull: true },
        language: { type: "varchar(8)", notNull: true },
        // The center letter first.
        letters: { type: "varchar(7)", notNull: true },
        number: { type: "integer", notNull: true },
    });
    pgm.addConstraint("daily_hives", "pk_daily_hives", "PRIMARY KEY (language, date_key)");
    pgm.addConstraint("daily_hives", "uq_daily_hives_number", "UNIQUE (language, number)");
}

export async function down(pgm: MigrationBuilder): Promise<void> {
    // The enum value stays: Postgres cannot drop one.
    pgm.dropTable("daily_hives");
}
