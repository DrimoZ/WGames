import { AuthError, HttpError, AppError } from "@wgames/shared";
import type { HttpNext, HttpRequest, HttpResponse } from "../util/http.type";
import { loggerService } from "../../system/logger/logger.service"
import { apiResponseBuilder } from "../util/response-builder.class"
import { DatabaseQueryError, DatabaseTransactionError, PG_CONSTRAINT_CODES } from "../../system/database/database.errors";
import { getRequestId } from "../util/request.id.util";

export function globalErrorHandler() {
    return (error: unknown, req: HttpRequest, res: HttpResponse, _next: HttpNext): void => {
        const requestId = getRequestId(req);

         if (error instanceof AuthError) {
            loggerService.warn(`[HTTP] Auth error — ${error.code}: ${error.message} | ${req.method} ${req.path}`, "HTTP");
            res.status(error.statusCode).json(
                apiResponseBuilder.authError([{ code: error.code, message: error.message }], requestId),
            );
            return;
        }

        if (error instanceof AppError) {
            loggerService.warn(`[HTTP] App error ${error.statusCode} — ${error.code}: ${error.message} | ${req.method} ${req.path}`, "HTTP");
            res.status(error.statusCode).json(
                apiResponseBuilder.error([{ code: error.code, message: error.message, details: error.details }], requestId),
            );
            return;
        }

        if (error instanceof HttpError) {
            loggerService.warn(`[HTTP] HTTP error ${error.statusCode} — ${error.code}: ${error.message} | ${req.method} ${req.path}`, "HTTP");
            res.status(error.statusCode).json(
                apiResponseBuilder.error([{ code: error.code, message: error.message }], requestId),
            );
            return;
        }

        if (error instanceof DatabaseQueryError || error instanceof DatabaseTransactionError) {
            if (error.sqlState === PG_CONSTRAINT_CODES.UNIQUE_VIOLATION) {
                const nameTaken = (error.rootCause as { constraint?: string } | undefined)?.constraint === "uq_users_display_name";
                res.status(409).json(
                    apiResponseBuilder.error([
                        nameTaken
                            ? { code: "DISPLAY_NAME_TAKEN", message: "Another player already uses this name." }
                            : { code: "CONFLICT", message: "A resource with this value already exists." },
                    ], requestId),
                );
                return;
            }

            if (error.sqlState === PG_CONSTRAINT_CODES.FOREIGN_KEY_VIOLATION) {
                res.status(422).json(
                    apiResponseBuilder.error([{ code: "INVALID_REFERENCE", message: "A referenced resource does not exist." }], requestId),
                );
                return;
            }

            if (error.isConstraintViolation) {
                res.status(422).json(
                    apiResponseBuilder.error([{ code: "CONSTRAINT_VIOLATION", message: "The request violates a data constraint." }], requestId),
                );
                return;
            }

            loggerService.error(`[HTTP] Database error (${error.type}) | ${req.method} ${req.path}`, error.rootCause, "HTTP");
            res.status(500).json(
                apiResponseBuilder.error([{ code: "INTERNAL_SERVER_ERROR", message: "An unexpected error occurred." }], requestId),
            );
            return;
        }

        loggerService.error(`[HTTP] Unhandled error | ${req.method} ${req.path}`, error, "HTTP");
        res.status(500).json(
            apiResponseBuilder.error([{ code: "INTERNAL_SERVER_ERROR", message: "An unexpected error occurred." }], requestId),
        );
    };
}