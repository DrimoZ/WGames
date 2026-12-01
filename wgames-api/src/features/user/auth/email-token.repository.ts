import { databaseService } from "../../../system/database/database.service";

export type EmailTokenPurpose = "reset" | "verify";

class EmailTokenRepository {
    public async create(record: { userId: string; purpose: EmailTokenPurpose; tokenHash: string; email: string; expiresAt: Date }): Promise<void> {
        await databaseService.query(
            `INSERT INTO email_tokens (user_id, purpose, token_hash, email, expires_at) VALUES ($1, $2, $3, $4, $5)`,
            [record.userId, record.purpose, record.tokenHash, record.email, record.expiresAt],
        );
    }

    /** Uses a token once: @returns its user and address, null when unknown, used or expired. */
    public async consume(tokenHash: string, purpose: EmailTokenPurpose): Promise<{ user_id: string; email: string } | null> {
        const result = await databaseService.query<{ user_id: string; email: string }>(
            `UPDATE email_tokens SET used_at = NOW()
             WHERE token_hash = $1 AND purpose = $2 AND used_at IS NULL AND expires_at > NOW()
             RETURNING user_id, email`,
            [tokenHash, purpose],
        );
        return result.rows[0] ?? null;
    }

    public async cleanup(): Promise<number> {
        const result = await databaseService.query(
            `DELETE FROM email_tokens WHERE used_at IS NOT NULL OR expires_at < NOW()`,
        );
        return result.rowCount ?? 0;
    }
}

export const emailTokenRepository = new EmailTokenRepository();
