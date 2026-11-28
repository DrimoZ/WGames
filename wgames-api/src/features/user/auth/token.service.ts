import { createHmac, randomBytes } from "node:crypto";
import { SignJWT, jwtVerify, type JWTPayload } from "jose";
import { AuthError } from "@wgames/shared";
import { isJwtPayload, JwtPayload } from "../../../api/util/authenticated-request.type";
import { environmentConfigService } from "../../../system/config/environment.config.service";

class TokenService {

    // Life Cycle 

    protected constructor() {}

    // Interface

    // ── Access Token (JWT court-lived) ────────────────────────────────────────

    /**
     * Génère un access token JWT signé HS256.
     * TTL court (défaut 15min) — ne doit pas être stocké côté serveur.
     */
    public async signAccessToken( payload: Omit<JwtPayload, "iat" | "exp">, ttlSecondsOverride?: number): Promise<string> {
        const { jwtSecret, jwtIssuer, jwtAudience, accessTokenTtlSeconds } =
            environmentConfigService.authenticationConfig;

        const ttl = ttlSecondsOverride ?? accessTokenTtlSeconds;

        return new SignJWT({ sub: payload.sub, role: payload.role })
            .setProtectedHeader({ alg: "HS256" })
            .setIssuedAt()
            .setExpirationTime(`${ttl}s`)
            .setIssuer(jwtIssuer)
            .setAudience(jwtAudience)
            .sign(this._encodeSecret(jwtSecret));
    }

    /**
     * Vérifie et décode un access token.
     * Lance AuthError si invalide, expiré, mauvais issuer/audience.
     */
    public async verifyAccessToken(token: string): Promise<JwtPayload> {
        const { jwtSecret, jwtIssuer, jwtAudience } =
            environmentConfigService.authenticationConfig;

        try {
            const { payload } = await jwtVerify(token, this._encodeSecret(jwtSecret), {
                issuer: jwtIssuer,
                audience: jwtAudience,
                algorithms: ["HS256"],
            });

            if (!isJwtPayload(payload)) throw AuthError.invalidToken();

            return payload;
        } catch (error) {
            // jose lance des erreurs typées — on les mappe vers nos AuthError
            if (error instanceof AuthError) throw error;

            const name = (error as { code?: string }).code ?? (error as Error).name;

            if (name === "ERR_JWT_EXPIRED") throw AuthError.expiredToken();

            throw AuthError.invalidToken();
        }
    }

    // ── Refresh Token (opaque, stocké hashé) ──────────────────────────────────

    /**
     * Génère un refresh token opaque cryptographiquement sûr.
     * Retourne le token brut (à envoyer au client UNE SEULE FOIS) et son hash (à stocker en DB).
     */
    public generateRefreshToken(): { raw: string; hash: string } {
        const raw  = randomBytes(48).toString("base64url"); // 384 bits d'entropie
        const hash = this._hashToken(raw);
        return { raw, hash };
    }

    /**
     * Hash d'un token opaque pour comparaison en DB.
     * On ne stocke jamais le token brut.
     */
    public hashRefreshToken(raw: string): string {
        return this._hashToken(raw);
    }

    // Inner Work

    private _encodeSecret(secret: string): Uint8Array {
        return new TextEncoder().encode(secret);
    }

    private _hashToken(token: string): string {
        return createHmac("sha256", "refresh-token-hash-key")
            .update(token)
            .digest("hex");
    }

    
    // Instance

    private static _instance: TokenService;

    public static getInstance(): TokenService {
        if (!TokenService._instance) {
            TokenService._instance = new TokenService();
        }
        
        return TokenService._instance;
    }
}

export const tokenService = TokenService.getInstance();