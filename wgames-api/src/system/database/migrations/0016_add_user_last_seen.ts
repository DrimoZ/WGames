import { MigrationBuilder } from "node-pg-migrate";

export const shorthands = undefined;

// When the player last signed in or came back, to delete accounts left for 2 years.
export async function up(pgm: MigrationBuilder): Promise<void> {
    pgm.addColumn("users", {
        last_seen_at: { type: "timestamptz", notNull: true, default: pgm.func("NOW()") },
    });
}

export async function down(pgm: MigrationBuilder): Promise<void> {
    pgm.dropColumn("users", "last_seen_at");
}
