import type { HttpNext, HttpRequest, HttpResponse } from "../util/http.type";
import type { AuthenticatedRequest } from "../util/authenticated-request.type";
import { loggerService } from "../../system/logger/logger.service";
import { configService } from "../../system/config/config.service";
import { tokenService } from "../../features/user/auth/token.service";
import { authService } from "../../features/user/auth/auth.service";
import { extractBearerToken, verifyUserToken } from "./auth.middleware";

export const GUEST_COOKIE_NAME = "gid";

export function setGuestCookie(res: HttpResponse, accessToken: string, ttlSeconds: number): void {
    res.cookie(GUEST_COOKIE_NAME, accessToken, {
        httpOnly: true,
        secure:   configService.isProduction(),
        sameSite: "lax",
        maxAge:   ttlSeconds * 1000,
    });
}

/**
 * @returns the guest user id from the `gid` cookie, or null if missing, invalid or no longer a guest.
 */
export async function readGuestCookie(req: HttpRequest): Promise<string | null> {
    const token = req.cookies?.[GUEST_COOKIE_NAME] as string | undefined;
    if (!token) return null;

    try {
        const payload = await verifyUserToken(token);
        return payload.role === "GUEST" ? payload.sub : null;
    } catch {
        return null;
    }
}

/**
 * Resolves the current player: Bearer token first, then the guest cookie.
 * An invalid Bearer token fails with 401 instead of falling back to a guest.
 *
 * @param createGuest creates a guest user when no player is found.
 *   Only enable it on routes that actually play, every new client adds a row in `users`.
 */
export function resolvePlayer({ createGuest = false }: { createGuest?: boolean } = {}) {
    return async (req: HttpRequest, res: HttpResponse, next: HttpNext): Promise<void> => {
        try {
            const bearer = extractBearerToken(req);
            if (bearer) {
                (req as AuthenticatedRequest).user = await verifyUserToken(bearer);
                next();
                return;
            }

            const guestToken = req.cookies?.[GUEST_COOKIE_NAME] as string | undefined;
            if (guestToken) {
                try {
                    (req as AuthenticatedRequest).user = await verifyUserToken(guestToken);
                    next();
                    return;
                } catch {
                    loggerService.debug("[resolvePlayer] Invalid guest cookie ignored.", "Auth");
                }
            }

            if (!createGuest) {
                next();
                return;
            }

            const { user, accessToken, expiresIn } = await authService.createGuestSession();
            (req as AuthenticatedRequest).user = await tokenService.verifyAccessToken(accessToken);
            setGuestCookie(res, accessToken, expiresIn);

            loggerService.debug(`[resolvePlayer] Guest created: ${user.id}`, "Auth");
            next();
        } catch (error) {
            next(error);
        }
    };
}
