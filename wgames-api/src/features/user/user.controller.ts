import { AppError, isSkin, isUserRole, UserRoleEnum, type Skin } from "@wgames/shared";
import type { LetterResult, UserExportDto } from "@wgames/shared";
import { userRepository } from "./user.repository";
import { accountEmailService } from "./auth/account-email.service";
import { mailLanguage } from "./auth/auth.controller";
import { gameRepository } from "../game/game.repository";
import { AuthenticatedRequest, getAuthUser } from "../../api/util/authenticated-request.type";
import { HttpNext, HttpRequest, HttpResponse } from "../../api/util/http.type";
import { ListUsersParams, usersService } from "./user.service";
import { apiResponseBuilder } from "../../api/util/response-builder.class";
import { getRequestId } from "../../api/util/request.id.util";

class UsersController {
    public getMe = async (req: HttpRequest, res: HttpResponse, next: HttpNext): Promise<void> => {
        try {
            const { sub } = getAuthUser(req);
            const user = await usersService.getById(sub);
            if (!user) { next(AppError.notFound("User not found.", "USER_NOT_FOUND")); return; }
            this._ok(req, res, user);
        } catch (error) { next(error); }
    };

    public sendVerification = async (req: HttpRequest, res: HttpResponse, next: HttpNext): Promise<void> => {
        try {
            const user = await usersService.getById(getAuthUser(req).sub);
            if (!user) { next(AppError.notFound("User not found.", "USER_NOT_FOUND")); return; }
            if (!user.emailVerified) accountEmailService.sendVerification(user.id, user.email, mailLanguage(req.body));
            this._ok(req, res, null);
        } catch (error) { next(error); }
    };

    /** Everything kept about the signed in player, as JSON: GDPR rights of access and portability. */
    public exportMe = async (req: HttpRequest, res: HttpResponse, next: HttpNext): Promise<void> => {
        try {
            const { sub } = getAuthUser(req);
            const [user, lastSeen, sessions] = await Promise.all([
                usersService.getById(sub),
                userRepository.findLastSeen(sub),
                gameRepository.findAllForExport(sub),
            ]);
            if (!user || !lastSeen) { next(AppError.notFound("User not found.", "USER_NOT_FOUND")); return; }

            const data: UserExportDto = {
                exportedAt: new Date().toISOString(),
                account: { ...user, lastSeenAt: lastSeen.toISOString() },
                games: sessions.map((session) => {
                    const state = session.state as { answer?: string; guesses?: { guess: string; result: LetterResult[] }[] };
                    return {
                        game: session.slug,
                        language: session.language,
                        dateKey: session.date_key,
                        status: session.status,
                        score: session.score,
                        startedAt: session.started_at.toISOString(),
                        endedAt: session.ended_at?.toISOString() ?? null,
                        answer: session.status === "playing" ? null : state.answer ?? null,
                        guesses: (state.guesses ?? []).map(({ guess, result }) => ({ guess, result })),
                    };
                }),
            };
            this._ok(req, res, data);
        } catch (error) { next(error); }
    };

    public updateMe = async (req: HttpRequest, res: HttpResponse, next: HttpNext): Promise<void> => {
        try {
            const { sub } = getAuthUser(req);
            const body = this._requireObject(req.body);
            const user = await usersService.updateOwnProfile({
                userId: sub,
                email: this._optionalString(body["email"], "email"),
                displayName: this._optionalString(body["displayName"], "displayName"),
                adsOff: this._optionalBoolean(body["adsOff"], "adsOff"),
                skin: this._optionalSkin(body["skin"]),
                currentPassword: this._optionalString(body["currentPassword"], "currentPassword"),
            });
            if (body["email"] !== undefined && !user.emailVerified) {
                accountEmailService.sendVerification(user.id, user.email, mailLanguage(body));
            }
            this._ok(req, res, user);
        } catch (error) { next(error); }
    };

    public changeMyPassword = async (req: HttpRequest, res: HttpResponse, next: HttpNext): Promise<void> => {
        try {
            const { sub } = getAuthUser(req);
            const { currentPassword, newPassword } = this._requireStrings(req.body, ["currentPassword", "newPassword"]);
            await usersService.changeOwnPassword({ userId: sub, currentPassword, newPassword });
            this._ok(req, res, { passwordChanged: true });
        } catch (error) { next(error); }
    };

    public deleteMe = async (req: HttpRequest, res: HttpResponse, next: HttpNext): Promise<void> => {
        try {
            const { sub } = getAuthUser(req);
            const { currentPassword } = this._requireStrings(req.body, ["currentPassword"]);
            await usersService.deleteOwnAccount({ userId: sub, currentPassword });
            this._ok(req, res, { deleted: true });
        } catch (error) { next(error); }
    };

    public createUser = async (req: HttpRequest, res: HttpResponse, next: HttpNext): Promise<void> => {
        try {
            const { email, displayName, password } = this._requireStrings(req.body, ["email", "displayName", "password"]);
            const role = this._optionalRole((req.body as Record<string, unknown>)["role"]);
            const user = await usersService.createUser({ email, displayName, password, role });
            res.status(201).json(apiResponseBuilder.success(user, getRequestId(req)));
        } catch (error) { next(error); }
    };

    public listUsers = async (req: HttpRequest, res: HttpResponse, next: HttpNext): Promise<void> => {
        try {
            const params = this._parseListParams(req);
            const result = await usersService.listUsers(params);
            res.status(200).json(apiResponseBuilder.success(result, getRequestId(req)));
        } catch (error) { next(error); }
    };

    public getUserById = async (req: HttpRequest, res: HttpResponse, next: HttpNext): Promise<void> => {
        try {
            const user = await usersService.getById(this._requireParam(req, "id"));
            if (!user) { next(AppError.notFound("User not found.", "USER_NOT_FOUND")); return; }
            this._ok(req, res, user);
        } catch (error) { next(error); }
    };

    public updateUser = async (req: HttpRequest, res: HttpResponse, next: HttpNext): Promise<void> => {
        try {
            const body = this._requireObject(req.body);
            const user = await usersService.updateUser({
                id: this._requireParam(req, "id"),
                email: this._optionalString(body["email"], "email"),
                displayName: this._optionalString(body["displayName"], "displayName"),
                role: this._optionalRole(body["role"]),
            });
            this._ok(req, res, user);
        } catch (error) { next(error); }
    };

    public updateUserRole = async (req: HttpRequest, res: HttpResponse, next: HttpNext): Promise<void> => {
        try {
            const role = (req.body as Record<string, unknown> | undefined)?.["role"];
            if (!isUserRole(role)) {
                throw AppError.badRequest(
                    `Role must be one of: ${Object.values(UserRoleEnum).join(", ")}.`,
                    "INVALID_ROLE",
                );
            }
            const user = await usersService.updateUserRole(this._requireParam(req, "id"), role);
            this._ok(req, res, user);
        } catch (error) { next(error); }
    };

    public deleteUser = async (req: HttpRequest, res: HttpResponse, next: HttpNext): Promise<void> => {
        try {
            await usersService.deleteUser(this._requireParam(req, "id"));
            this._ok(req, res, { deleted: true });
        } catch (error) { next(error); }
    };

    private _ok<TData>(req: HttpRequest, res: HttpResponse, data: TData): void {
        res.status(200).json(apiResponseBuilder.success(data, getRequestId(req)));
    }

    private _requireObject(body: unknown): Record<string, unknown> {
        if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw AppError.badRequest("Request body must be a JSON object.", "INVALID_BODY");
        }
        return body as Record<string, unknown>;
    }

    private _requireStrings<K extends string>(body: unknown, keys: K[]): Record<K, string> {
        const record = this._requireObject(body);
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

    private _optionalString(value: unknown, field: string): string | undefined {
        if (value === undefined || value === null) return undefined;
        if (typeof value !== "string" || value.trim().length === 0) {
            throw AppError.badRequest(`${field} must be a non-empty string.`, "INVALID_FIELD");
        }
        return value;
    }

    private _optionalSkin(value: unknown): Skin | undefined {
        if (value === undefined || value === null) return undefined;
        if (!isSkin(value)) throw AppError.badRequest("Unknown skin.", "INVALID_FIELD");
        return value;
    }

    private _optionalBoolean(value: unknown, field: string): boolean | undefined {
        if (value === undefined || value === null) return undefined;
        if (typeof value !== "boolean") {
            throw AppError.badRequest(`${field} must be true or false.`, "INVALID_FIELD");
        }
        return value;
    }

    private _optionalRole(value: unknown): UserRoleEnum | undefined {
        if (value === undefined || value === null) return undefined;
        if (!isUserRole(value)) {
            throw AppError.badRequest(
                `Role must be one of: ${Object.values(UserRoleEnum).join(", ")}.`,
                "INVALID_ROLE",
            );
        }
        return value;
    }

    private _requireParam(req: HttpRequest, key: string): string {
        const value = req.params[key];
        if (typeof value !== "string" || value.trim().length === 0) {
            throw AppError.badRequest(`Route parameter '${key}' is required.`, "MISSING_PARAM");
        }
        return value;
    }

    private _parseListParams(req: HttpRequest): ListUsersParams {
        const rawLimit = req.query["limit"];
        const rawOffset = req.query["offset"];

        return {
            limit: typeof rawLimit === "string" ? parseInt(rawLimit, 10) || undefined : undefined,
            offset: typeof rawOffset === "string" ? parseInt(rawOffset, 10) || undefined : undefined,
        };
    }
}

export const usersController = new UsersController();