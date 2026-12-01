import { MigrationBuilder } from "node-pg-migrate";

export const shorthands = undefined;

// Ads can be turned off by anyone with an account, for free.
export async function up(pgm: MigrationBuilder): Promise<void> {
    pgm.addColumn("users", {
        ads_off: { type: "boolean", notNull: true, default: false },
    });
}

export async function down(pgm: MigrationBuilder): Promise<void> {
    pgm.dropColumn("users", "ads_off");
}
