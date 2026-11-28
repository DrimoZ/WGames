export class AppError extends Error {
    public readonly code: string;
    public readonly statusCode: number;

    private constructor(statusCode: number, code: string, message: string) {
        super(message);
        this.name = "AppError";
        this.statusCode = statusCode;
        this.code = code;
    }

    public static badRequest(message: string, code = "BAD_REQUEST"): AppError {
        return new AppError(400, code, message);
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
}