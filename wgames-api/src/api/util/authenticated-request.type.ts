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
 * Runtime check that a decoded JWT payload has the JwtPayload shape.
 */
export function isJwtPayload(payload: unknown): payload is JwtPayload {
    if (typeof payload !== "object" || payload === null) return false;

    const p = payload as Record<string, unknown>;

    return (
        typeof p["sub"] === "string" && p["sub"].length > 0 &&
        typeof p["role"] === "string" && p["role"].length > 0 &&
        typeof p["iat"] === "number" &&
        typeof p["exp"] === "number" &&
        // iss/aud are already checked by jose's jwtVerify().
        p["exp"] > p["iat"]
    );
}

/**
 * Returns `req.user` set by requireAuth(), or throws AuthError when it is missing.
 */
export function getAuthUser(req: Request): JwtPayload {
    const user = (req as AuthenticatedRequest).user;
    if (!user) throw AuthError.missingToken();
    return user;
}