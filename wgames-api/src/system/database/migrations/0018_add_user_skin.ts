import { MigrationBuilder } from "node-pg-migrate";

export const shorthands = undefined;

// The board skin the player picked among the ones their streak earned.
export async function up(pgm: MigrationBuilder): Promise<void> {
    pgm.addColumn("users", {
        skin: { type: "varchar(16)", notNull: true, default: "highlighter" },
    });
}

export async function down(pgm: MigrationBuilder): Promise<void> {
    pgm.dropColumn("users", "skin");
}
