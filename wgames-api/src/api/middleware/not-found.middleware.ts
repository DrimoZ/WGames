import { HttpError } from "@wgames/shared";
import type { HttpNext, HttpRequest, HttpResponse } from "../util/http.type";

export function notFoundHandler() {
    return (req: HttpRequest, res: HttpResponse, next: HttpNext): void => {
        next(HttpError.notFound(`Route ${req.method} ${req.path} not found.`));
    };
}