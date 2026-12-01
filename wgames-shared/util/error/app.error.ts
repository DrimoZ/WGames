export class AppError extends Error {
    public readonly code: string;
    public readonly statusCode: number;
    /** Sent to the client with the error, so it can build its own message. */
    public readonly details?: Record<string, unknown>;

    private constructor(statusCode: number, code: string, message: string, details?: Record<string, unknown>) {
        super(message);
        this.name = "AppError";
        this.statusCode = statusCode;
        this.code = code;
        this.details = details;
    }

    public static badRequest(message: string, code = "BAD_REQUEST", details?: Record<string, unknown>): AppError {
        return new AppError(400, code, message, details);
    }

    public static unavailable(message: string, code = "SERVICE_UNAVAILABLE"): AppError {
        return new AppError(503, code, message);
    }

    public static notFound(message: string, code = "NOT_FOUND"): AppError {
        return new AppError(404, code, message);
    }

    public static conflict(message: string, code = "CONFLICT"): AppError {
        return new AppError(409, code, message);
    }

    public static forbidden(message: string, code = "FORBIDDEN"): AppError {
        return new AppError(403, code, message);
    }

    public static tooManyRequests(message: string, code = "TOO_MANY_REQUESTS"): AppError {
        return new AppError(429, code, message);
    }
}