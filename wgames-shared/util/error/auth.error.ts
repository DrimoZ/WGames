import { HttpError } from './http.error.js'

export class AuthError extends HttpError {
    public readonly isAuthError = true;

    private constructor(statusCode: number, code: string, message: string) {
        super(statusCode, code, message);
        this.name = "AuthError";
    }

    // 401 — pas de token, token malformé, token expiré
    public static missingToken(): AuthError {
        return new AuthError(401, "MISSING_TOKEN", "Authentication token is required.");
    }

    public static invalidToken(): AuthError {
        return new AuthError(401, "INVALID_TOKEN", "Authentication token is invalid or malformed.");
    }

    public static expiredToken(): AuthError {
        return new AuthError(401, "EXPIRED_TOKEN", "Authentication token has expired.");
    }

    // 403 — token valide mais rôle insuffisant
    public static insufficientRole(required: string): AuthError {
        return new AuthError(
            403,
            "INSUFFICIENT_ROLE",
            `Access denied. Required role: ${required}.`,
        );
    }
}