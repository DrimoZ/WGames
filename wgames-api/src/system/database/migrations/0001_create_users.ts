import { MigrationBuilder } from "node-pg-migrate";

export const shorthands = undefined;

export async function up(pgm: MigrationBuilder): Promise<void> {
    // Extension pour les UUIDs v4
    pgm.createExtension("pgcrypto", { ifNotExists: true });

    pgm.createType("user_role", ["GUEST", "USER", "ADMIN"]);

    pgm.createTable("users", {
        id: {
            type: "uuid",
            primaryKey: true,
            default: pgm.func("gen_random_uuid()"),
            notNull: true,
        },
        email: {
            type: "varchar(255)",
            notNull: true,
            unique: true,
        },
        display_name: {
            type: "varchar(80)",
            notNull: true,
        },
        password_hash: {
            type: "text",
            notNull: true,
        },
        role: {
            type: "user_role",
            notNull: true,
            default: "USER",
        },
        // Timestamp utilisé pour invalider tous les tokens émis AVANT cette date.
        // Mis à jour lors d'un changement de mot de passe, email, ou suppression de compte.
        tokens_valid_after: {
            type: "timestamptz",
            notNull: true,
            default: pgm.func("NOW()"),
        },
        created_at: {
            type: "timestamptz",
            notNull: true,
            default: pgm.func("NOW()"),
        },
        updated_at: {
            type: "timestamptz",
            notNull: true,
            default: pgm.func("NOW()"),
        },
    });

    pgm.createIndex("users", "email");
    pgm.createIndex("users", "role");
}

export async function down(pgm: MigrationBuilder): Promise<void> {
    pgm.dropTable("users");
    pgm.dropType("user_role");
}