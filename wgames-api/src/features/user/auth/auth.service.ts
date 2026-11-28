import { AppError, AuthError, UserRoleEnum } from "@wgames/shared";
import type { UserDto } from "@wgames/shared";
import { usersService } from "../user.service";
import { userRepository } from "../user.repository";
import { passwordService } from "../../../system/password/password.service";
import { tokenService } from "./token.service";
import { refreshTokenRepository } from "./refresh-token.repository";
import { environmentConfigService } from "../../../system/config/environment.config.service";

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

// TTL du guest — access token long pour éviter les refreshs fréquents
// Le guest n'a pas de vraie identité à protéger
const GUEST_ACCESS_TOKEN_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 jours

class AuthService {

    // Life Cycke

    private constructor() {}

    // ── Guest ─────────────────────────────────────────────────────────────────

    /**
     * Crée un user GUEST anonyme et émet ses tokens.
     * Appelé automatiquement par le middleware quand aucun token valide n'est présent.
     * Le displayName est généré automatiquement — le guest ne choisit pas.
     */
    public async createGuestSession(): Promise<{ user: UserDto; accessToken: string; expiresIn: number }> {
        const guestTag = crypto.randomUUID().replace(/-/g, "").toUpperCase();

        const row = await userRepository.createGuest({
            email:       `guest_${guestTag}@wgames.internal`,
            displayName: `Guest_${guestTag.slice(0, 6)}`,
            role:        UserRoleEnum.GUEST,
        });

        const user = usersService.toUserDto(row);

        const accessToken = await tokenService.signAccessToken(
            { sub: user.id, role: user.role },
            GUEST_ACCESS_TOKEN_TTL_SECONDS,
        );

        return { user, accessToken, expiresIn: GUEST_ACCESS_TOKEN_TTL_SECONDS };
    }

    /**
     * Upgrade un guest vers un vrai compte USER.
     * Appelé lors du register() si le user avait une session guest.
     * Réutilise le même user_id — toutes les game_sessions restent liées.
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

    // ── Register ──────────────────────────────────────────────────────────────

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

    // ── Login ─────────────────────────────────────────────────────────────────

    public async login(params: {
        email: string;
        password: string;
    }): Promise<LoginResult> {
        // On récupère le user avec le hash — on vérifie toujours le mot de passe
        // même si le user n'existe pas (timing attack mitigation)
        const row = await userRepository.findByEmailWithPassword(
            params.email.trim().toLowerCase(),
        );

        // Dummy verify si le user n'existe pas — même durée que le vrai verify
        const passwordValid = row
            ? await passwordService.verifyPassword(params.password, row.password_hash)
            : await passwordService.dummyVerify();

        if (!row || !passwordValid) {
            throw AppError.badRequest(
                "Invalid email or password.",
                "INVALID_CREDENTIALS",
            );
        }

        const user = usersService.toUserDto(row);
        const tokens = await this._issueTokens(user.id, user.role, null);

        return { user, tokens };
    }

    // ── Refresh ───────────────────────────────────────────────────────────────

    /**
     * Rotation de refresh token :
     * 1. Vérifie que le token existe et est actif
     * 2. Révoque l'ancien token
     * 3. Détecte la réutilisation (token déjà révoqué = vol potentiel → révoque toute la famille)
     * 4. Vérifie que le user est toujours valide
     * 5. Émet un nouveau couple access/refresh token dans la même famille
     */
    public async refresh(rawRefreshToken: string): Promise<AuthTokens> {
        const hash = tokenService.hashRefreshToken(rawRefreshToken);

        // On cherche d'abord sans filtre pour détecter la réutilisation
        const tokenRow = await refreshTokenRepository.findByHash(hash);

        if (!tokenRow) throw AuthError.invalidToken();

        // Token révoqué = réutilisation détectée → vol potentiel
        // On révoque toute la famille pour invalider toutes les sessions dérivées
        if (tokenRow.revoked_at !== null) {
            await refreshTokenRepository.revokeFamilyById(tokenRow.family_id);
            throw AuthError.invalidToken();
        }

        // Token expiré
        if (tokenRow.expires_at < new Date()) {
            await refreshTokenRepository.revokeById(tokenRow.id);
            throw AuthError.expiredToken();
        }

        // A concurrent refresh won the race: reject without revoking the family.
        if (!(await refreshTokenRepository.revokeById(tokenRow.id))) {
            throw AuthError.invalidToken();
        }

        // Vérifie que le user existe encore et que ses tokens sont valides
        const authState = await userRepository.findAuthStateById(tokenRow.user_id);

        if (!authState) throw AuthError.invalidToken();

        // tokens_valid_after — si le token a été émis avant cette date, il est invalide
        if (tokenRow.created_at < authState.tokens_valid_after) {
            throw AuthError.invalidToken();
        }

        // Émet un nouveau couple dans la même famille (rotation)
        return this._issueTokens(authState.id, authState.role, tokenRow.family_id);
    }

    // ── Logout ────────────────────────────────────────────────────────────────

    /**
     * Logout simple — révoque le refresh token fourni.
     */
    public async logout(rawRefreshToken: string): Promise<void> {
        const hash = tokenService.hashRefreshToken(rawRefreshToken);
        const tokenRow = await refreshTokenRepository.findActiveByHash(hash);

        // Silencieux si le token n'existe pas — logout idempotent
        if (tokenRow) {
            await refreshTokenRepository.revokeById(tokenRow.id);
        }
    }

    /**
     * Logout global — révoque TOUS les refresh tokens de l'utilisateur.
     * Appelé lors d'un changement de mot de passe ou à la demande de l'utilisateur.
     */
    public async logoutAll(userId: string): Promise<void> {
        await refreshTokenRepository.revokeAllForUser(userId);
        await userRepository.invalidateTokensForUser(userId);
    }

    // Inner Work

    private async _issueTokens(
        userId: string,
        role: UserRoleEnum,
        familyId: string | null,
    ): Promise<AuthTokens> {
        const { refreshTokenTtlSeconds, accessTokenTtlSeconds } =
            environmentConfigService.authenticationConfig;

        const accessToken = await tokenService.signAccessToken({ sub: userId, role });

        const { raw, hash } = tokenService.generateRefreshToken();
        const expiresAt = new Date(Date.now() + refreshTokenTtlSeconds * 1000);

        await refreshTokenRepository.create({
            tokenHash: hash,
            userId,
            familyId:  familyId ?? crypto.randomUUID(),
            expiresAt,
        });

        return {
            accessToken,
            refreshToken:         raw,
            accessTokenExpiresIn: accessTokenTtlSeconds,
        };
    }

    // Instance

    private static _instance: AuthService;

    public static getInstance(): AuthService {
        if (!AuthService._instance) {
            AuthService._instance = new AuthService();
        }
        
        return AuthService._instance;
    }
}

export const authService = AuthService.getInstance();