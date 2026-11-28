export class HttpError extends Error {
    public readonly statusCode: number;
    public readonly code: string;

    constructor(statusCode: number, code: string, message: string) {
        super(message);
        this.name = "HttpError";
        this.statusCode = statusCode;
        this.code = code;
    }

    // Factories pour les cas les plus courants
    public static badRequest(message: string, code = "BAD_REQUEST"): HttpError {
        return new HttpError(400, code, message);
    }

    public static unauthorized(message: string, code = "UNAUTHORIZED"): HttpError {
        return new HttpError(401, code, message);
    }

    public static forbidden(message: string, code = "FORBIDDEN"): HttpError {
        return new HttpError(403, code, message);
    }

    public static notFound(message: string, code = "NOT_FOUND"): HttpError {
        return new HttpError(404, code, message);
    }

    public static internal(message: string, code = "INTERNAL_SERVER_ERROR"): HttpError {
        return new HttpError(500, code, message);
    }
}