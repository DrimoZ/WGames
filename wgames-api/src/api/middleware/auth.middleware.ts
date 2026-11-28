import { AuthError, UserRoleEnum } from "@wgames/shared";
import type { AuthenticatedRequest, JwtPayload } from "../util/authenticated-request.type";
import type { HttpNext, HttpRequest, HttpResponse } from "../util/http.type";
import { tokenService } from "../../features/user/auth/token.service";
import { userRepository } from "../../features/user/user.repository";

export function extractBearerToken(req: HttpRequest): string | null {
    const header = req.headers.authorization;
    if (!header?.startsWith("Bearer ")) return null;
    const token = header.slice(7).trim();
    return token.length > 0 ? token : null;
}

/**
 * Verifies an access token and checks it against the user's current state in database.
 * The returned role comes from the database, not from the token.
 */
export async function verifyUserToken(token: string): Promise<JwtPayload> {
    const payload = await tokenService.verifyAccessToken(token);
    const authState = await userRepository.findAuthStateById(payload.sub);

    if (!authState) throw AuthError.invalidToken();

    // iat has a one-second precision, tokens_valid_after does not.
    if (payload.iat < Math.floor(authState.tokens_valid_after.getTime() / 1000)) {
        throw AuthError.expiredToken();
    }

    return { ...payload, role: authState.role };
}

/**
 * Requires a valid Bearer token and sets `req.user`.
 */
export function requireAuth() {
    return async (req: HttpRequest, res: HttpResponse, next: HttpNext): Promise<void> => {
        try {
            const token = extractBearerToken(req);
            if (!token) throw AuthError.missingToken();

            (req as AuthenticatedRequest).user = await verifyUserToken(token);
            next();
        } catch (error) {
            next(error);
        }
    };
}

/**
 * Guard de rôle — à utiliser APRÈS requireAuth().
 */
export function requireRole(...roles: UserRoleEnum[]) {
    return (req: HttpRequest, res: HttpResponse, next: HttpNext): void => {
        const user = (req as AuthenticatedRequest).user;

        if (!user) {
            next(AuthError.missingToken());
            return;
        }

        if (!roles.includes(user.role)) {
            next(AuthError.insufficientRole(roles.join(" | ")));
            return;
        }

        next();
    };
}