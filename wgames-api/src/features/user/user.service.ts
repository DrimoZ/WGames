import { AppError, hasEarnedSkin, isUserDto, isUserRole, LANGUAGES, UserDto, UserRoleEnum, validateDto, type Skin } from '@wgames/shared';
import { gameRepository } from '../game/game.repository';
import { dailyStreak } from '../game/game-stats.function';
import { parisDateKey } from '../game/paris-date.function';
import { userRepository } from './user.repository';
import { isOffensiveName, isReservedName, isUnreadableName } from './display-name.function';
import { passwordService } from '../../system/password/password.service';
import { signInLock } from './auth/sign-in-lock';
import { PublicUserRow, UserRow } from './util/user-row.type';

const LIST_DEFAULT_LIMIT  = 50;
const LIST_MAX_LIMIT      = 200;

export type ListUsersParams = {
    limit?: number;
    offset?: number;
};

export type ListUsersResult = {
    users: UserDto[];
    total: number;
    limit: number;
    offset: number;
};

class UsersService {
    public async getById(id: string): Promise<UserDto | null> {
        const row = await userRepository.findPublicById(id);
        return row ? this._toDto(row) : null;
    }

    public async listUsers(params: ListUsersParams = {}): Promise<ListUsersResult> {
        const limit  = Math.min(params.limit  ?? LIST_DEFAULT_LIMIT, LIST_MAX_LIMIT);
        const offset = Math.max(params.offset ?? 0, 0);

        const { rows, total } = await userRepository.list(limit, offset);

        return {
            users: rows.map(row => this._toDto(row)),
            total,
            limit,
            offset,
        };
    }

    public async createUser(params: {
        email: string;
        displayName: string;
        password: string;
        role?: UserRoleEnum;
    }): Promise<UserDto> {
        const email       = this.normalizeEmail(params.email);
        const displayName = this.normalizeDisplayName(params.displayName);
        const role        = params.role ?? UserRoleEnum.USER;

        if (!isUserRole(role)) throw AppError.badRequest("Invalid user role.", "INVALID_ROLE");

        const passwordHash = await passwordService.hashPassword(params.password);
        const row = await userRepository.create({ email, displayName, passwordHash, role });

        return this._toDto(row);
    }

    public async updateOwnProfile(params: {
        userId: string;
        email?: string;
        displayName?: string;
        adsOff?: boolean;
        skin?: Skin;
        currentPassword?: string;
    }): Promise<UserDto> {
        const update: { email?: string; displayName?: string; adsOff?: boolean; skin?: Skin } = { adsOff: params.adsOff };

        if (params.skin !== undefined) {
            if (!hasEarnedSkin(params.skin, await bestDailyStreak(params.userId))) {
                throw AppError.forbidden("Keep your streak going to earn this skin.", "SKIN_LOCKED");
            }
            update.skin = params.skin;
        }

        if (params.email !== undefined) {
            await this._assertCurrentPassword(params.userId, params.currentPassword);
            update.email = this.normalizeEmail(params.email);
        }

        if (params.displayName !== undefined) {
            update.displayName = this.normalizeDisplayName(params.displayName);
        }

        const row = await userRepository.update(params.userId, update);
        if (!row) throw AppError.notFound("User not found.", "USER_NOT_FOUND");

        if (update.email !== undefined) {
            await userRepository.invalidateTokensForUser(params.userId);
        }

        return this._toDto(row);
    }

    public async changeOwnPassword(params: {
        userId: string;
        currentPassword: string;
        newPassword: string;
    }): Promise<void> {
        await this._assertCurrentPassword(params.userId, params.currentPassword);

        const passwordHash = await passwordService.hashPassword(params.newPassword);

        const row = await userRepository.update(params.userId, { passwordHash });
        if (!row) throw AppError.notFound("User not found.", "USER_NOT_FOUND");

        await userRepository.invalidateTokensForUser(params.userId);
    }

    public async deleteOwnAccount(params: {
        userId: string;
        currentPassword: string;
    }): Promise<void> {
        await this._assertCurrentPassword(params.userId, params.currentPassword);
        await this._assertNotLastAdmin(params.userId);

        const deleted = await userRepository.delete(params.userId);
        if (!deleted) throw AppError.notFound("User not found.", "USER_NOT_FOUND");

        // Best effort: the user row is already gone.
        await userRepository.invalidateTokensForUser(params.userId).catch(() => {});
    }

    public async updateUser(params: {
        id: string;
        email?: string;
        displayName?: string;
        role?: UserRoleEnum;
    }): Promise<UserDto> {
        if (params.role !== undefined && !isUserRole(params.role)) {
            throw AppError.badRequest("Invalid user role.", "INVALID_ROLE");
        }

        if (params.role !== undefined && params.role !== UserRoleEnum.ADMIN) {
            await this._assertNotLastAdmin(params.id);
        }

        const update = {
            email:       params.email       !== undefined ? this.normalizeEmail(params.email) : undefined,
            displayName: params.displayName !== undefined ? this.normalizeDisplayName(params.displayName) : undefined,
            role:        params.role,
        };

        const row = await userRepository.update(params.id, update);
        if (!row) throw AppError.notFound("User not found.", "USER_NOT_FOUND");

        if (update.email !== undefined || update.role !== undefined) {
            await userRepository.invalidateTokensForUser(params.id);
        }

        return this._toDto(row);
    }

    public async updateUserRole(id: string, role: UserRoleEnum): Promise<UserDto> {
        if (!isUserRole(role)) throw AppError.badRequest("Invalid user role.", "INVALID_ROLE");
        if (role !== UserRoleEnum.ADMIN) await this._assertNotLastAdmin(id);

        const row = await userRepository.updateRole(id, role);
        if (!row) throw AppError.notFound("User not found.", "USER_NOT_FOUND");

        await userRepository.invalidateTokensForUser(id);

        return this._toDto(row);
    }

    public async deleteUser(id: string): Promise<void> {
        await this._assertNotLastAdmin(id);
        const deleted = await userRepository.delete(id);
        if (!deleted) throw AppError.notFound("User not found.", "USER_NOT_FOUND");

        // Best effort: the user row is already gone.
        await userRepository.invalidateTokensForUser(id).catch(() => {});
    }

    public async findByEmailWithPassword(email: string) {
        return userRepository.findByEmailWithPassword(this.normalizeEmail(email));
    }

    public toUserDto(row: UserRow | PublicUserRow): UserDto {
        return this._toDto(row);
    }

    // Without an administrator nobody can reach the admin screens again, short of editing the database.
    private async _assertNotLastAdmin(userId: string): Promise<void> {
        if (await userRepository.isLastAdmin(userId)) {
            throw AppError.conflict("The last administrator cannot be removed.", "LAST_ADMIN");
        }
    }

    private async _assertCurrentPassword(userId: string, currentPassword?: string): Promise<void> {
        if (!currentPassword) {
            throw AppError.badRequest("Current password is required.", "PASSWORD_REQUIRED");
        }

        // Same lock as signing in, on its own key: someone holding a stolen access token must not be able
        // to guess the password here. Not shared with the email key, so signing in stays possible.
        const lockKey = `password:${userId}`;
        if (signInLock.isLocked(lockKey)) {
            throw AppError.tooManyRequests("Too many failed attempts. Try again in a few minutes.", "ACCOUNT_LOCKED");
        }

        const user = await userRepository.findByIdWithPassword(userId);
        if (!user) throw AppError.notFound("User not found.", "USER_NOT_FOUND");

        const valid = await passwordService.verifyPassword(currentPassword, user.password_hash);
        if (!valid) {
            signInLock.fail(lockKey);
            throw AppError.badRequest("Current password is incorrect.", "PASSWORD_INVALID");
        }
        signInLock.clear(lockKey);
    }

    public normalizeEmail(email: string): string {
        const normalized = email.trim().toLowerCase();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
            throw AppError.badRequest("A valid email address is required.", "INVALID_EMAIL");
        }
        return normalized;
    }

    public normalizeDisplayName(displayName: string): string {
        const normalized = displayName.trim().replace(/\s+/g, " ");
        if (normalized.length < 2 || normalized.length > 80) {
            throw AppError.badRequest(
                "Display name must be between 2 and 80 characters.",
                "INVALID_DISPLAY_NAME",
            );
        }
        if (isOffensiveName(normalized) || isReservedName(normalized) || isUnreadableName(normalized)) {
            throw AppError.badRequest("This name is not allowed.", "DISPLAY_NAME_NOT_ALLOWED");
        }
        return normalized;
    }

    private _toDto(row: PublicUserRow): UserDto {
        return validateDto<UserDto>("UserDto", isUserDto, {
            id:          row.id,
            email:       row.email,
            displayName: row.display_name,
            role:        row.role,
            adsOff:      row.ads_off,
            emailVerified: row.email_verified_at !== null,
            skin:        row.skin,
            createdAt:   row.created_at.toISOString(),
            updatedAt:   row.updated_at.toISOString(),
        });
    }
}

export const usersService = new UsersService();

/** The best streak of any daily game, in any language: what earns the skins. */
async function bestDailyStreak(userId: string): Promise<number> {
    const dailies = (await gameRepository.findAll()).filter((game) => game.config["mode"] === "daily");
    let best = 0;
    for (const game of dailies) {
        for (const language of LANGUAGES) {
            const sessions = await gameRepository.findFinishedSessions(game.id, userId, language);
            const days = sessions.filter((s) => s.date_key).map((s) => ({ dateKey: s.date_key!, won: s.status === "won" }));
            best = Math.max(best, dailyStreak(days, parisDateKey()).best);
        }
    }
    return best;
}
