import type { HttpRequest } from "./http.type";

export function getRequestId(req: HttpRequest): string | undefined {
    return req.headers["x-request-id"] as string | undefined;
}