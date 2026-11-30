import { databaseService } from "../../../system/database/database.service";
import { CreateRefreshTokenRecord, RefreshTokenRow } from "../util/refresh-token-row.type";

class RefreshTokenRepository {
    public async create(record: CreateRefreshTokenRecord): Promise<RefreshTokenRow> {
        const result = await databaseService.query<RefreshTokenRow>(
            `INSERT INTO refresh_tokens (token_hash, user_id, family_id, expires_at)
             VALUES ($1, $2, $3, $4)
             RETURNING *`,
            [record.tokenHash, record.userId, record.familyId, record.expiresAt],
        );
        return result.rows[0]!;
    }

    public async findActiveByHash(tokenHash: string): Promise<RefreshTokenRow | null> {
        const result = await databaseService.query<RefreshTokenRow>(
            `SELECT * FROM refresh_tokens
             WHERE token_hash = $1
               AND revoked_at IS NULL
               AND expires_at > NOW()
             LIMIT 1`,
            [tokenHash],
        );
        return result.rows[0] ?? null;
    }

    public async findById(id: string): Promise<RefreshTokenRow | null> {
        const result = await databaseService.query<RefreshTokenRow>(
            `SELECT * FROM refresh_tokens WHERE id = $1 LIMIT 1`,
            [id],
        );
        return result.rows[0] ?? null;
    }

    /** Records which token replaced these ones. */
    public async setReplacedBy(ids: string[], replacementId: string): Promise<void> {
        await databaseService.query(
            `UPDATE refresh_tokens SET replaced_by = $2 WHERE id = ANY($1::uuid[])`,
            [ids, replacementId],
        );
    }

    public async findByHash(tokenHash: string): Promise<RefreshTokenRow | null> {
        const result = await databaseService.query<RefreshTokenRow>(
            `SELECT * FROM refresh_tokens
             WHERE token_hash = $1
             LIMIT 1`,
            [tokenHash],
        );
        return result.rows[0] ?? null;
    }

    /** @returns false if the token was already revoked. */
    public async revokeById(id: string): Promise<boolean> {
        const result = await databaseService.query(
            `UPDATE refresh_tokens
             SET revoked_at = NOW()
             WHERE id = $1 AND revoked_at IS NULL`,
            [id],
        );
        return (result.rowCount ?? 0) > 0;
    }

    public async revokeFamilyById(familyId: string): Promise<void> {
        await databaseService.query(
            `UPDATE refresh_tokens
             SET revoked_at = NOW()
             WHERE family_id = $1 AND revoked_at IS NULL`,
            [familyId],
        );
    }

    public async revokeAllForUser(userId: string): Promise<void> {
        await databaseService.query(
            `UPDATE refresh_tokens
             SET revoked_at = NOW()
             WHERE user_id = $1 AND revoked_at IS NULL`,
            [userId],
        );
    }

    public async cleanup(): Promise<number> {
        const result = await databaseService.query(
            `DELETE FROM refresh_tokens
             WHERE expires_at < NOW()
                OR revoked_at < NOW() - INTERVAL '30 days'`,
        );
        return result.rowCount ?? 0;
    }
}

export const refreshTokenRepository = new RefreshTokenRepository();