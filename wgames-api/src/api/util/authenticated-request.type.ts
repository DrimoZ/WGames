import type { Request } from "express";
import type { UserRoleEnum } from "@wgames/shared";
import { AuthError } from "@wgames/shared";

export type JwtPayload = {
    sub: string;
    role: UserRoleEnum;
    iat: number;
    exp: number;
    iss?: string;
    aud?: string;
};

export type AuthenticatedRequest = Request & {
    user: JwtPayload;
};

/**
 * Type guard runtime — vérifie qu'un payload JWT décodé correspond bien à JwtPayload.
 * Utilisé dans tokenService.verifyAccessToken() après le decode jose.
 */
export function isJwtPayload(payload: unknown): payload is JwtPayload {
    if (typeof payload !== "object" || payload === null) return false;

    const p = payload as Record<string, unknown>;

    return (
        typeof p["sub"] === "string" && p["sub"].length > 0 &&
        typeof p["role"] === "string" && p["role"].length > 0 &&
        typeof p["iat"] === "number" &&
        typeof p["exp"] === "number" &&
        // On ne vérifie pas iss/aud ici — jose le fait déjà dans jwtVerify()
        // avec les options issuer/audience. Double vérification inutile.
        p["exp"] > p["iat"] // sanity check basique
    );
}

/**
 * Extrait req.user après passage par requireAuth().
 * Lance AuthError si user n'est pas présent.
 */
export function getAuthUser(req: Request): JwtPayload {
    const user = (req as AuthenticatedRequest).user;
    if (!user) throw AuthError.missingToken();
    return user;
}