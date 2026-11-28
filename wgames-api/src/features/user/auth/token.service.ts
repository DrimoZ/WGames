import { createHmac, randomBytes } from "node:crypto";
import { SignJWT, jwtVerify, type JWTPayload } from "jose";
import { AuthError } from "@wgames/shared";
import { isJwtPayload, JwtPayload } from "../../../api/util/authenticated-request.type";
import { environmentConfigService } from "../../../system/config/environment.config.service";

class TokenService {

    protected constructor() {}

    /**
     * Signs a short-lived HS256 access token. It is never stored server-side.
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
     * Throws AuthError when the token is invalid, expired or has the wrong issuer/audience.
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
            if (error instanceof AuthError) throw error;

            const name = (error as { code?: string }).code ?? (error as Error).name;

            if (name === "ERR_JWT_EXPIRED") throw AuthError.expiredToken();

            throw AuthError.invalidToken();
        }
    }

    /**
     * Creates an opaque refresh token. `raw` goes to the client once, only `hash` is stored.
     */
    public generateRefreshToken(): { raw: string; hash: string } {
        const raw  = randomBytes(48).toString("base64url");
        const hash = this._hashToken(raw);
        return { raw, hash };
    }

    public hashRefreshToken(raw: string): string {
        return this._hashToken(raw);
    }

    private _encodeSecret(secret: string): Uint8Array {
        return new TextEncoder().encode(secret);
    }

    private _hashToken(token: string): string {
        return createHmac("sha256", "refresh-token-hash-key")
            .update(token)
            .digest("hex");
    }

    
    private static _instance: TokenService;

    public static getInstance(): TokenService {
        if (!TokenService._instance) {
            TokenService._instance = new TokenService();
        }
        
        return TokenService._instance;
    }
}

export const tokenService = TokenService.getInstance();