import { MigrationBuilder } from "node-pg-migrate";

export const shorthands = undefined;

// Set by an administrator: the word is never an answer again, whatever the word lists say.
export async function up(pgm: MigrationBuilder): Promise<void> {
    pgm.addColumn("words", {
        banned: { type: "boolean", notNull: true, default: false },
    });
}

export async function down(pgm: MigrationBuilder): Promise<void> {
    pgm.dropColumn("words", "banned");
}
