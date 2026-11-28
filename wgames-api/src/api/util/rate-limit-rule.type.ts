import { HttpRequest } from "./http.type";

export type RateLimitRule = {
    windowMs: number;
    limit: number;
    keyResolver: (req: HttpRequest) => string;
    applyIf?: (req: HttpRequest) => boolean;
    skipSuccessfulRequests?: boolean;
};

export type RateLimitDecision = | {
    allowed: true;
    limit: number;
    remaining: number;
    resetUnixSeconds: number;
    retryAfterSeconds?: never;
} | {
    allowed: false;
    limit: number;
    remaining: 0;
    resetUnixSeconds: number;
    retryAfterSeconds: number;
};