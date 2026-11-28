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
        // Hash SHA-256 du token — on ne stocke JAMAIS le token brut
        // Si la table est compromise, les tokens restent inutilisables
        token_hash: {
            type: "varchar(64)",
            notNull: true,
            unique: true,
        },
        user_id: {
            type: "uuid",
            notNull: true,
            references: "users(id)",
            onDelete: "CASCADE", // suppression user = suppression de tous ses tokens
        },
        // Famille de rotation — tous les tokens d'une même session partagent le même family_id.
        // Si un token révoqué est réutilisé, on révoque toute la famille (détection de vol).
        family_id: {
            type: "uuid",
            notNull: true,
            default: pgm.func("gen_random_uuid()"),
        },
        expires_at: {
            type: "timestamptz",
            notNull: true,
        },
        // Token utilisé = révoqué après rotation. On garde l'entrée pour
        // détecter les réutilisations (refresh token reuse detection).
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
    // Index partiel sur les tokens actifs uniquement — les requêtes de validation
    // ne portent que sur les tokens non révoqués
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