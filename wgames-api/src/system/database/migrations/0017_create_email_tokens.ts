import { MigrationBuilder } from "node-pg-migrate";

export const shorthands = undefined;

// Links sent by email: resetting a password, confirming an address. Only a hash of the token is kept.
export async function up(pgm: MigrationBuilder): Promise<void> {
    pgm.createTable("email_tokens", {
        id: { type: "uuid", primaryKey: true, default: pgm.func("gen_random_uuid()") },
        user_id: { type: "uuid", notNull: true, references: "users(id)", onDelete: "CASCADE" },
        purpose: { type: "varchar(16)", notNull: true },
        token_hash: { type: "char(64)", notNull: true, unique: true },
        email: { type: "varchar(255)", notNull: true },
        expires_at: { type: "timestamptz", notNull: true },
        used_at: { type: "timestamptz" },
        created_at: { type: "timestamptz", notNull: true, default: pgm.func("NOW()") },
    });
    pgm.createIndex("email_tokens", "user_id");
    pgm.addColumn("users", { email_verified_at: { type: "timestamptz" } });
}

export async function down(pgm: MigrationBuilder): Promise<void> {
    pgm.dropColumn("users", "email_verified_at");
    pgm.dropTable("email_tokens");
}
