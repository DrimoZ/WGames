import { AppError, AuthError, UserRoleEnum } from "@wgames/shared";
import type { UserDto } from "@wgames/shared";
import { usersService } from "../user.service";
import { userRepository } from "../user.repository";
import { gameRepository } from "../../game/game.repository";
import { passwordService } from "../../../system/password/password.service";
import { tokenService } from "./token.service";
import { refreshTokenRepository } from "./refresh-token.repository";
import type { RefreshTokenRow } from "../util/refresh-token-row.type";
import { config } from "../../../system/config/config";
import { signInLock } from "./sign-in-lock";

export type AuthTokens = {
    accessToken: string;
    refreshToken: string;
    accessTokenExpiresIn: number;
};

export type LoginResult = {
    user: UserDto;
    tokens: AuthTokens;
};

export type RegisterResult = LoginResult;

// Guests get a long-lived access token and no refresh token: there is no real identity to protect.
const GUEST_ACCESS_TOKEN_TTL_SECONDS = 60 * 60 * 24 * 7;

// Kept short: during this window a reused token no longer revokes its family.
const REUSE_GRACE_MS = 10_000;

class AuthService {
    /**
     * Creates an anonymous GUEST user with a generated display name and signs its access token.
     */
    public async createGuestSession(): Promise<{ user: UserDto; accessToken: string; expiresIn: number }> {
        const guestTag = crypto.randomUUID().replace(/-/g, "").toUpperCase();

        const row = await userRepository.createGuest({
            email:       `guest_${guestTag}@wgames.internal`,
            displayName: `Guest_${guestTag.slice(0, 6)}`,
            role:        UserRoleEnum.GUEST,
        });

        const user = usersService.toUserDto(row);

        return { user, ...(await this.signGuestToken(user.id)) };
    }

    public async signGuestToken(userId: string): Promise<{ accessToken: string; expiresIn: number }> {
        const accessToken = await tokenService.signAccessToken(
            { sub: userId, role: UserRoleEnum.GUEST },
            GUEST_ACCESS_TOKEN_TTL_SECONDS,
        );
        return { accessToken, expiresIn: GUEST_ACCESS_TOKEN_TTL_SECONDS };
    }

    /**
     * Turns a guest into a USER account. The user id is kept so its game sessions stay attached.
     */
    public async upgradeGuest(params: {
        guestUserId: string;
        email: string;
        displayName: string;
        password: string;
    }): Promise<RegisterResult> {
        const email        = usersService.normalizeEmail(params.email);
        const displayName  = usersService.normalizeDisplayName(params.displayName);
        const passwordHash = await passwordService.hashPassword(params.password);

        const row = await userRepository.upgradeGuest({
            id:           params.guestUserId,
            email,
            displayName,
            passwordHash,
            role:         UserRoleEnum.USER,
        });

        if (!row) throw AppError.badRequest("This account is not a guest.", "NOT_A_GUEST");

        const user = usersService.toUserDto(row);

        await refreshTokenRepository.revokeAllForUser(user.id);

        const tokens = await this._issueTokens(user.id, user.role, null);

        return { user, tokens };
    }

    public async register(params: { email: string; displayName: string; password: string; guestUserId?: string; }): Promise<RegisterResult> {
        if (params.guestUserId) {
            return this.upgradeGuest({
                guestUserId:  params.guestUserId,
                email:        params.email,
                displayName:  params.displayName,
                password:     params.password,
            });
        }

        const user = await usersService.createUser({
            email:       params.email,
            displayName: params.displayName,
            password:    params.password,
            role:        UserRoleEnum.USER,
        });

        const tokens = await this._issueTokens(user.id, user.role, null);

        return { user, tokens };
    }

    public async login(params: {
        email: string;
        password: string;
        guestUserId?: string;
    }): Promise<LoginResult> {
        const email = params.email.trim().toLowerCase();
        if (signInLock.isLocked(email)) {
            throw AppError.tooManyRequests("Too many failed sign-ins. Try again in a few minutes.", "ACCOUNT_LOCKED");
        }
        const row = await userRepository.findByEmailWithPassword(email);

        // Unknown emails still pay for a hash so response time does not reveal which accounts exist.
        const passwordValid = row
            ? await passwordService.verifyPassword(params.password, row.password_hash)
            : await passwordService.dummyVerify();

        if (!row || !passwordValid) {
            signInLock.fail(email);
            throw AppError.badRequest(
                "Invalid email or password.",
                "INVALID_CREDENTIALS",
            );
        }

        signInLock.clear(email);
        if (params.guestUserId) {
            await gameRepository.claimSessions(params.guestUserId, row.id);
            await userRepository.delete(params.guestUserId);
        }
        const user = usersService.toUserDto(row);
        const tokens = await this._issueTokens(user.id, user.role, null);

        return { user, tokens };
    }

    /**
     * Rotates a refresh token within its family. Reusing a revoked token revokes the whole family,
     * since it means the token was probably stolen, unless its replacement was never used: then the
     * answer that carried the replacement was lost (page closed, network cut) and it rotates again.
     */
    public async refresh(rawRefreshToken: string): Promise<AuthTokens> {
        const hash = tokenService.hashRefreshToken(rawRefreshToken);

        // Revoked tokens are looked up too, to detect reuse.
        const tokenRow = await refreshTokenRepository.findByHash(hash);

        if (!tokenRow) throw AuthError.invalidToken();

        if (tokenRow.revoked_at !== null) {
            // ponytail: a thief who uses a stolen token before its owner keeps a session too, until one
            // of them presents a token whose replacement was used. Accepted to stop losing sessions.
            const replacement = tokenRow.replaced_by ? await refreshTokenRepository.findById(tokenRow.replaced_by) : null;
            if (
                replacement !== null &&
                replacement.revoked_at === null &&
                tokenRow.expires_at > new Date() &&
                (await refreshTokenRepository.revokeById(replacement.id))
            ) {
                return this._rotate(tokenRow, [tokenRow.id, replacement.id]);
            }

            // Another tab sharing the cookie may have rotated it a moment ago: refused, but not a theft.
            if (Date.now() - tokenRow.revoked_at.getTime() > REUSE_GRACE_MS) {
                await refreshTokenRepository.revokeFamilyById(tokenRow.family_id);
            }
            throw AuthError.invalidToken();
        }

        if (tokenRow.expires_at < new Date()) {
            await refreshTokenRepository.revokeById(tokenRow.id);
            throw AuthError.expiredToken();
        }

        // A concurrent refresh won the race: reject without revoking the family.
        if (!(await refreshTokenRepository.revokeById(tokenRow.id))) {
            throw AuthError.invalidToken();
        }

        return this._rotate(tokenRow, [tokenRow.id]);
    }

    /** Issues the next token of the family, recorded as the replacement of `replaced`. */
    private async _rotate(tokenRow: RefreshTokenRow, replaced: string[]): Promise<AuthTokens> {
        const authState = await userRepository.findAuthStateById(tokenRow.user_id);

        if (!authState) throw AuthError.invalidToken();

        if (tokenRow.created_at < authState.tokens_valid_after) {
            throw AuthError.invalidToken();
        }

        return this._issueTokens(authState.id, authState.role, tokenRow.family_id, replaced);
    }

    public async logout(rawRefreshToken: string): Promise<void> {
        const hash = tokenService.hashRefreshToken(rawRefreshToken);
        const tokenRow = await refreshTokenRepository.findActiveByHash(hash);

        // Unknown tokens are ignored so logout stays idempotent.
        if (tokenRow) {
            await refreshTokenRepository.revokeById(tokenRow.id);
        }
    }

    /**
     * Revokes every refresh token of the user and invalidates the access tokens already issued.
     */
    public async logoutAll(userId: string): Promise<void> {
        await refreshTokenRepository.revokeAllForUser(userId);
        await userRepository.invalidateTokensForUser(userId);
    }

    private async _issueTokens(
        userId: string,
        role: UserRoleEnum,
        familyId: string | null,
        replaced: string[] = [],
    ): Promise<AuthTokens> {
        const { refreshTokenTtlSeconds, accessTokenTtlSeconds } =
            config.auth;

        const accessToken = await tokenService.signAccessToken({ sub: userId, role });
        await userRepository.touchLastSeen(userId);

        const { raw, hash } = tokenService.generateRefreshToken();
        const expiresAt = new Date(Date.now() + refreshTokenTtlSeconds * 1000);

        const created = await refreshTokenRepository.create({
            tokenHash: hash,
            userId,
            familyId:  familyId ?? crypto.randomUUID(),
            expiresAt,
        });
        if (replaced.length) await refreshTokenRepository.setReplacedBy(replaced, created.id);

        return {
            accessToken,
            refreshToken:         raw,
            accessTokenExpiresIn: accessTokenTtlSeconds,
        };
    }
}

export const authService = new AuthService();