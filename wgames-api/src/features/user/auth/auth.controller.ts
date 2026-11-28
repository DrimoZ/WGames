import { AppError } from "@wgames/shared";
import { HttpNext, HttpRequest, HttpResponse } from "../../../api/util/http.type";
import { authService } from "./auth.service";
import { apiResponseBuilder } from "../../../api/util/response-builder.class";
import { getRequestId } from "../../../api/util/request.id.util";
import { getAuthUser } from "../../../api/util/authenticated-request.type";
import { GUEST_COOKIE_NAME, readGuestCookie, setGuestCookie } from "../../../api/middleware/resolve-player.middleware";

// Cookie sécurisé pour le refresh token
// HttpOnly + Secure + SameSite=Strict = inaccessible depuis JS, HTTPS only, pas de CSRF
const REFRESH_TOKEN_COOKIE = "rt";
const REFRESH_COOKIE_OPTIONS = {
    httpOnly: true,
    secure:   true,         // HTTPS uniquement — mettre false en dev si besoin
    sameSite: "strict" as const,
    path:     "/api/v1/auth",   // logout needs it too, not only refresh
    maxAge:   0,            // défini dynamiquement selon le TTL configuré
} as const;

class AuthController {

    // Life Cycke

    private constructor() {}

    // Interface

    public guest = async (req: HttpRequest, res: HttpResponse, next: HttpNext): Promise<void> => {
        try {
            const { user, accessToken, expiresIn } = await authService.createGuestSession();

            setGuestCookie(res, accessToken, expiresIn);

            res.status(201).json(apiResponseBuilder.success(
                { user, accessToken, expiresIn },
                getRequestId(req),
            ));
        } catch (error) { next(error); }
    };

    public register = async (req: HttpRequest, res: HttpResponse, next: HttpNext): Promise<void> => {
        try {
            const { email, displayName, password } = this._requireStrings(req.body, [
                "email", "displayName", "password",
            ]);

            const guestUserId = (await readGuestCookie(req)) ?? undefined;

            const { user, tokens } = await authService.register({
                email, displayName, password, guestUserId,
            });

            this._setRefreshCookie(res, tokens.refreshToken);
            if (guestUserId) res.clearCookie(GUEST_COOKIE_NAME);

            res.status(201).json(apiResponseBuilder.success(
                { user, accessToken: tokens.accessToken, expiresIn: tokens.accessTokenExpiresIn },
                getRequestId(req),
            ));
        } catch (error) { next(error); }
    };

    public login = async (req: HttpRequest, res: HttpResponse, next: HttpNext): Promise<void> => {
        try {
            const { email, password } = this._requireStrings(req.body, ["email", "password"]);

            const { user, tokens } = await authService.login({ email, password });

            this._setRefreshCookie(res, tokens.refreshToken);

            res.status(200).json(apiResponseBuilder.success(
                { user, accessToken: tokens.accessToken, expiresIn: tokens.accessTokenExpiresIn },
                getRequestId(req),
            ));
        } catch (error) { next(error); }
    };

    public refresh = async (req: HttpRequest, res: HttpResponse, next: HttpNext): Promise<void> => {
        try {
            // Le refresh token vient du cookie HttpOnly — jamais du body
            const rawToken = req.cookies?.[REFRESH_TOKEN_COOKIE] as string | undefined;
            if (!rawToken) throw AppError.badRequest("Refresh token is missing.", "MISSING_REFRESH_TOKEN");

            const tokens = await authService.refresh(rawToken);

            this._setRefreshCookie(res, tokens.refreshToken);

            res.status(200).json(apiResponseBuilder.success(
                { accessToken: tokens.accessToken, expiresIn: tokens.accessTokenExpiresIn },
                getRequestId(req),
            ));
        } catch (error) { next(error); }
    };

    public logout = async (req: HttpRequest, res: HttpResponse, next: HttpNext): Promise<void> => {
        try {
            const rawToken = req.cookies?.[REFRESH_TOKEN_COOKIE] as string | undefined;

            if (rawToken) {
                await authService.logout(rawToken);
            }

            this._clearRefreshCookie(res);

            res.status(200).json(apiResponseBuilder.success(
                { loggedOut: true },
                getRequestId(req),
            ));
        } catch (error) { next(error); }
    };

    public logoutAll = async (req: HttpRequest, res: HttpResponse, next: HttpNext): Promise<void> => {
        try {
            const { sub } = getAuthUser(req);
            await authService.logoutAll(sub);
            this._clearRefreshCookie(res);

            res.status(200).json(apiResponseBuilder.success(
                { loggedOut: true, allSessionsRevoked: true },
                getRequestId(req),
            ));
        } catch (error) { next(error); }
    };

    public me = async (req: HttpRequest, res: HttpResponse, next: HttpNext): Promise<void> => {
        try {
            const { sub } = getAuthUser(req);
            const freshUser = await usersService.getById(sub);
            if (!freshUser) throw AppError.notFound("User not found.", "USER_NOT_FOUND");
            res.status(200).json(apiResponseBuilder.success(freshUser, getRequestId(req)));
        } catch (error) { next(error); }
    };

    // Inner Work

    private _setRefreshCookie(res: HttpResponse, token: string): void {
        const { refreshTokenTtlSeconds } = environmentConfigService.authenticationConfig;

        res.cookie(REFRESH_TOKEN_COOKIE, token, {
            ...REFRESH_COOKIE_OPTIONS,
            maxAge: refreshTokenTtlSeconds * 1000, // maxAge en ms pour Express
        });
    }

    private _clearRefreshCookie(res: HttpResponse): void {
        res.clearCookie(REFRESH_TOKEN_COOKIE, {
            ...REFRESH_COOKIE_OPTIONS,
            maxAge: 0,
        });
    }

    private _requireStrings<K extends string>(body: unknown, keys: K[]): Record<K, string> {
        if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw AppError.badRequest("Request body must be a JSON object.", "INVALID_BODY");
        }
        const record = body as Record<string, unknown>;
        const result = {} as Record<K, string>;
        for (const key of keys) {
            const value = record[key];
            if (typeof value !== "string" || value.trim().length === 0) {
                throw AppError.badRequest(`${key} is required.`, "MISSING_FIELD");
            }
            result[key] = value;
        }
        return result;
    }

    // Instance

    private static _instance: AuthController;

    public static getInstance(): AuthController {
        if (!AuthController._instance) {
            AuthController._instance = new AuthController();
        }
        
        return AuthController._instance;
    }
}

export const authController = AuthController.getInstance();

import { environmentConfigService } from "../../../system/config/environment.config.service";
import { usersService } from "../user.service";

