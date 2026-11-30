import { MigrationBuilder } from "node-pg-migrate";

export const shorthands = undefined;

// Which token replaced this one: when the answer to a refresh is lost, the client comes back with the
// old token while its replacement was never used, and that is not a theft.
export async function up(pgm: MigrationBuilder): Promise<void> {
    pgm.addColumn("refresh_tokens", {
        replaced_by: {
            type: "uuid",
            notNull: false,
            default: null,
            references: "refresh_tokens(id)",
            onDelete: "SET NULL",
        },
    });
}

export async function down(pgm: MigrationBuilder): Promise<void> {
    pgm.dropColumn("refresh_tokens", "replaced_by");
}
