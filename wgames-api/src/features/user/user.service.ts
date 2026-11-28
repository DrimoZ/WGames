import { AppError, isUserDto, isUserRole, UserDto, UserRoleEnum, validateDto } from '@wgames/shared';
import { userRepository } from './user.repository';
import { passwordService } from '../../system/password/password.service';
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

    // Life Cycle

    protected constructor() {}

    // Interface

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
        currentPassword?: string;
    }): Promise<UserDto> {
        const update: { email?: string; displayName?: string } = {};

        if (params.email !== undefined) {
            // Changer l'email requiert une confirmation de mot de passe
            await this._assertCurrentPassword(params.userId, params.currentPassword);
            update.email = this.normalizeEmail(params.email);
        }

        if (params.displayName !== undefined) {
            update.displayName = this.normalizeDisplayName(params.displayName);
        }

        const row = await userRepository.update(params.userId, update);
        if (!row) throw AppError.notFound("User not found.", "USER_NOT_FOUND");

        if (update.email !== undefined) {
            // Révocation des sessions après changement d'email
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

        // Transaction implicite : update + invalidation dans le bon ordre
        // Si l'update échoue, les tokens ne sont pas révoqués
        const row = await userRepository.update(params.userId, { passwordHash });
        if (!row) throw AppError.notFound("User not found.", "USER_NOT_FOUND");

        await userRepository.invalidateTokensForUser(params.userId);
    }

    public async deleteOwnAccount(params: {
        userId: string;
        currentPassword: string;
    }): Promise<void> {
        await this._assertCurrentPassword(params.userId, params.currentPassword);

        // Suppression en premier — si elle échoue, les tokens ne sont pas révoqués
        const deleted = await userRepository.delete(params.userId);
        if (!deleted) throw AppError.notFound("User not found.", "USER_NOT_FOUND");

        // Invalidation des tokens après suppression réussie
        // (best-effort — l'utilisateur n'existe plus de toute façon)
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

        const update = {
            email:       params.email       !== undefined ? this.normalizeEmail(params.email) : undefined,
            displayName: params.displayName !== undefined ? this.normalizeDisplayName(params.displayName) : undefined,
            role:        params.role,
        };

        const row = await userRepository.update(params.id, update);
        if (!row) throw AppError.notFound("User not found.", "USER_NOT_FOUND");

        // Si l'email ou le rôle changent, on invalide les sessions existantes
        if (update.email !== undefined || update.role !== undefined) {
            await userRepository.invalidateTokensForUser(params.id);
        }

        return this._toDto(row);
    }

    public async updateUserRole(id: string, role: UserRoleEnum): Promise<UserDto> {
        if (!isUserRole(role)) throw AppError.badRequest("Invalid user role.", "INVALID_ROLE");

        const row = await userRepository.updateRole(id, role);
        if (!row) throw AppError.notFound("User not found.", "USER_NOT_FOUND");

        await userRepository.invalidateTokensForUser(id);

        return this._toDto(row);
    }

    public async deleteUser(id: string): Promise<void> {
        // Suppression en premier — si elle échoue, on ne révoque rien
        const deleted = await userRepository.delete(id);
        if (!deleted) throw AppError.notFound("User not found.", "USER_NOT_FOUND");

        // Best-effort — l'utilisateur n'existe plus, mais on invalide au cas où
        // des tokens en cache seraient encore valides côté JWT
        await userRepository.invalidateTokensForUser(id).catch(() => {});
    }

    public async findByEmailWithPassword(email: string) {
        return userRepository.findByEmailWithPassword(this.normalizeEmail(email));
    }

    public toUserDto(row: UserRow | PublicUserRow): UserDto {
        return this._toDto(row);
    }

    // Inner work

    private async _assertCurrentPassword(userId: string, currentPassword?: string): Promise<void> {
        if (!currentPassword) {
            throw AppError.badRequest("Current password is required.", "PASSWORD_REQUIRED");
        }

        const user = await userRepository.findByIdWithPassword(userId);
        if (!user) throw AppError.notFound("User not found.", "USER_NOT_FOUND");

        const valid = await passwordService.verifyPassword(currentPassword, user.password_hash);
        if (!valid) throw AppError.badRequest("Current password is incorrect.", "PASSWORD_INVALID");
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
        return normalized;
    }

    private _toDto(row: PublicUserRow): UserDto {
        return validateDto<UserDto>("UserDto", isUserDto, {
            id:          row.id,
            email:       row.email,
            displayName: row.display_name,
            role:        row.role,
            createdAt:   row.created_at.toISOString(),
            updatedAt:   row.updated_at.toISOString(),
        });
    }

    // Instance

    private static _instance: UsersService;

    public static getInstance(): UsersService {
        if (!UsersService._instance) {
            UsersService._instance = new UsersService();
        }

        return UsersService._instance;
    }
}

export const usersService = UsersService.getInstance();