import { MigrationBuilder } from "node-pg-migrate";

export const shorthands = undefined;

export async function up(pgm: MigrationBuilder): Promise<void> {
    pgm.createTable("refresh_tokens", {
        id: {
            type: "uuid",
            primaryKey: true,
            default: pgm.func("gen_random_uuid()"),
            notNull: true,
        },
        // Only the hash is stored, so a leaked table gives no usable tokens.
        token_hash: {
            type: "varchar(64)",
            notNull: true,
            unique: true,
        },
        user_id: {
            type: "uuid",
            notNull: true,
            references: "users(id)",
            onDelete: "CASCADE",
        },
        // Every token rotated from the same login shares a family. Reusing a revoked token revokes the family.
        family_id: {
            type: "uuid",
            notNull: true,
            default: pgm.func("gen_random_uuid()"),
        },
        expires_at: {
            type: "timestamptz",
            notNull: true,
        },
        // Rotated tokens are revoked, not deleted, so reuse can be detected.
        revoked_at: {
            type: "timestamptz",
            notNull: false,
            default: null,
        },
        created_at: {
            type: "timestamptz",
            notNull: true,
            default: pgm.func("NOW()"),
        },
    });

    pgm.createIndex("refresh_tokens", "user_id");
    pgm.createIndex("refresh_tokens", "family_id");
    pgm.createIndex("refresh_tokens", "token_hash", {
        where: "revoked_at IS NULL",
        name: "refresh_tokens_active_token_hash_idx",
    });
    pgm.createIndex("refresh_tokens", "expires_at", {
        where: "revoked_at IS NULL",
        name: "refresh_tokens_active_expires_at_idx",
    });
}

export async function down(pgm: MigrationBuilder): Promise<void> {
    pgm.dropTable("refresh_tokens");
}