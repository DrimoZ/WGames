import { UserRoleEnum } from "@wgames/shared";
import { databaseService } from "../../system/database/database.service";
import type {
    CreateUserRecord,
    PublicUserRow,
    UpdateUserRecord,
    UserAuthStateRow,
    UserRow,
} from "./util/user-row.type";

class UserRepository {
    public async createGuest(record: { email: string; displayName: string; role: UserRoleEnum; }): Promise<PublicUserRow> {
        const result = await databaseService.query<PublicUserRow>(
            `INSERT INTO users (email, display_name, password_hash, role)
            VALUES ($1, $2, '', $3)
            RETURNING id, email, display_name, role, ads_off, email_verified_at, skin, created_at, updated_at`,
            [record.email, record.displayName, record.role],
        );
        return result.rows[0]!;
    }

    /** @returns null if the user is not a guest. */
    public async upgradeGuest(record: { id: string; email: string; displayName: string; passwordHash: string; role: UserRoleEnum; }): Promise<PublicUserRow | null> {
        const result = await databaseService.query<PublicUserRow>(
            `UPDATE users
            SET email              = $2,
                display_name       = $3,
                password_hash      = $4,
                role               = $5,
                tokens_valid_after = NOW(),
                updated_at         = NOW()
            WHERE id = $1 AND role = 'GUEST'
            RETURNING id, email, display_name, role, ads_off, email_verified_at, skin, created_at, updated_at`,
            [record.id, record.email, record.displayName, record.passwordHash, record.role],
        );
        return result.rows[0] ?? null;
    }

    public async create(record: CreateUserRecord): Promise<PublicUserRow> {
        const result = await databaseService.query<PublicUserRow>(
            `INSERT INTO users (email, display_name, password_hash, role)
             VALUES ($1, $2, $3, $4)
             RETURNING id, email, display_name, role, ads_off, email_verified_at, skin, created_at, updated_at`,
            [record.email, record.displayName, record.passwordHash, record.role],
        );

        return result.rows[0]!;
    }

    public async findPublicById(id: string): Promise<PublicUserRow | null> {
        const result = await databaseService.query<PublicUserRow>(
            `SELECT id, email, display_name, role, ads_off, email_verified_at, skin, created_at, updated_at
             FROM users WHERE id = $1 LIMIT 1`,
            [id],
        );
        return result.rows[0] ?? null;
    }

    public async findByEmailWithPassword(email: string): Promise<UserRow | null> {
        const result = await databaseService.query<UserRow>(
            `SELECT id, email, display_name, password_hash, role, ads_off, email_verified_at, skin, tokens_valid_after, created_at, updated_at
             FROM users WHERE email = $1 LIMIT 1`,
            [email],
        );
        return result.rows[0] ?? null;
    }

    public async findByIdWithPassword(id: string): Promise<UserRow | null> {
        const result = await databaseService.query<UserRow>(
            `SELECT id, email, display_name, password_hash, role, ads_off, email_verified_at, skin, tokens_valid_after, created_at, updated_at
             FROM users WHERE id = $1 LIMIT 1`,
            [id],
        );
        return result.rows[0] ?? null;
    }

    public async findAuthStateById(id: string): Promise<UserAuthStateRow | null> {
        const result = await databaseService.query<UserAuthStateRow>(
            `SELECT id, email, role, tokens_valid_after
             FROM users WHERE id = $1 LIMIT 1`,
            [id],
        );
        return result.rows[0] ?? null;
    }

    public async list(limit: number, offset: number): Promise<{ rows: PublicUserRow[]; total: number }> {
        const [dataResult, countResult] = await Promise.all([
            databaseService.query<PublicUserRow>(
                `SELECT id, email, display_name, role, ads_off, email_verified_at, skin, created_at, updated_at
                 FROM users ORDER BY created_at DESC LIMIT $1 OFFSET $2`,
                [limit, offset],
            ),
            databaseService.query<{ count: string }>(
                `SELECT COUNT(*) AS count FROM users`,
            ),
        ]);

        return {
            rows: dataResult.rows,
            total: parseInt(countResult.rows[0]?.count ?? "0", 10),
        };
    }

    public async update(id: string, record: UpdateUserRecord): Promise<PublicUserRow | null> {
        if (Object.keys(record).length === 0) {
            return this.findPublicById(id);
        }

        const updates: string[] = [];
        const values: unknown[] = [id];

        if (record.email !== undefined) {
            values.push(record.email);
            // Cast twice the same way, or Postgres deduces two types for one parameter.
            updates.push(`email = $${values.length}::text`);
            // Postgres reads the old row on the right: the proof only goes when the address changes.
            updates.push(`email_verified_at = CASE WHEN email = $${values.length}::text THEN email_verified_at END`);
        }
        if (record.displayName !== undefined) {
            values.push(record.displayName);
            updates.push(`display_name = $${values.length}`);
        }
        if (record.passwordHash !== undefined) {
            values.push(record.passwordHash);
            updates.push(`password_hash = $${values.length}`);
        }
        if (record.role !== undefined) {
            values.push(record.role);
            updates.push(`role = $${values.length}`);
        }
        if (record.skin !== undefined) {
            values.push(record.skin);
            updates.push(`skin = $${values.length}`);
        }
        if (record.adsOff !== undefined) {
            values.push(record.adsOff);
            updates.push(`ads_off = $${values.length}`);
        }

        // The keys may all be undefined: nothing to change.
        if (updates.length === 0) return this.findPublicById(id);

        const result = await databaseService.query<PublicUserRow>(
            `UPDATE users
             SET ${updates.join(", ")}, updated_at = NOW()
             WHERE id = $1
             RETURNING id, email, display_name, role, ads_off, email_verified_at, skin, created_at, updated_at`,
            values,
        );

        return result.rows[0] ?? null;
    }

    public async invalidateTokensForUser(id: string): Promise<void> {
        await databaseService.query(
            `UPDATE users SET tokens_valid_after = NOW(), updated_at = NOW() WHERE id = $1`,
            [id],
        );
    }

    /**
     * Deletes guests who have not started a game for `days` days, with their sessions.
     * A visit without a game does not keep them: the privacy page promises this delay.
     * @returns the number of guests deleted.
     */
    public async deleteInactiveGuests(days: number): Promise<number> {
        const result = await databaseService.query(
            `DELETE FROM users u
             WHERE u.role = 'GUEST'
               AND u.created_at < NOW() - make_interval(days => $1)
               AND NOT EXISTS (
                   SELECT 1 FROM game_sessions s
                   WHERE s.user_id = u.id AND s.started_at > NOW() - make_interval(days => $1)
               )`,
            [days],
        );
        return result.rowCount ?? 0;
    }

    /** Accounts with no sign-in and no game for `days` days, with their games. Admins are kept. */
    public async deleteInactiveUsers(days: number): Promise<number> {
        const result = await databaseService.query(
            `DELETE FROM users u
             WHERE u.role = 'USER'
               AND u.last_seen_at < NOW() - make_interval(days => $1)
               AND NOT EXISTS (
                   SELECT 1 FROM game_sessions s
                   WHERE s.user_id = u.id AND s.started_at > NOW() - make_interval(days => $1)
               )`,
            [days],
        );
        return result.rowCount ?? 0;
    }

    public async findLastSeen(id: string): Promise<Date | null> {
        const result = await databaseService.query<{ last_seen_at: Date }>(
            `SELECT last_seen_at FROM users WHERE id = $1`,
            [id],
        );
        return result.rows[0]?.last_seen_at ?? null;
    }

    /** @returns false when the account no longer uses this address. */
    public async markEmailVerified(id: string, email: string): Promise<boolean> {
        const result = await databaseService.query(
            `UPDATE users SET email_verified_at = NOW() WHERE id = $1 AND email = $2`,
            [id, email],
        );
        return (result.rowCount ?? 0) > 0;
    }

    public async touchLastSeen(id: string): Promise<void> {
        await databaseService.query(`UPDATE users SET last_seen_at = NOW() WHERE id = $1`, [id]);
    }

    /** True when this account is the only administrator left. */
    public async isLastAdmin(id: string): Promise<boolean> {
        const result = await databaseService.query<{ last: boolean }>(
            `SELECT (SELECT role FROM users WHERE id = $1) = 'ADMIN'
                AND (SELECT COUNT(*) FROM users WHERE role = 'ADMIN') = 1 AS last`,
            [id],
        );
        return result.rows[0]?.last === true;
    }

    public async updateRole(id: string, role: UserRoleEnum): Promise<PublicUserRow | null> {
        return this.update(id, { role });
    }

    public async delete(id: string): Promise<boolean> {
        const result = await databaseService.query(
            `DELETE FROM users WHERE id = $1`,
            [id],
        );
        return (result.rowCount ?? 0) > 0;
    }
}

export const userRepository = new UserRepository();