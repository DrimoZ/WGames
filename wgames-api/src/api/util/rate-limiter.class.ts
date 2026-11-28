import { HttpRequest } from "./http.type";
import { RateLimitDecision, RateLimitRule } from "./rate-limit-rule.type";
import { RateLimitStore } from "./rate-limit-store.class";

// Hard cap per key so a flood cannot grow memory without bound.
const MAX_TIMESTAMPS_PER_KEY = 10_000;

const CLEANUP_BATCH_SIZE = 500;

export class RateLimiter {

    private readonly _cleanupHandle: NodeJS.Timeout;
    private readonly _maxWindowMs: number;

    constructor(
        private readonly _store: RateLimitStore,
        private readonly _rules: RateLimitRule[],
        cleanupIntervalMs = 60_000,
    ) {
        if (_rules.length === 0) {
            throw new Error("[RateLimiter] At least one rule must be provided.");
        }

        this._maxWindowMs = Math.max(..._rules.map(r => r.windowMs));

        this._cleanupHandle = setInterval(() => this._cleanupAsync(), cleanupIntervalMs);
        this._cleanupHandle.unref();
    }

    /**
     * Returns the first blocking decision, otherwise the one with the lowest `remaining`
     * so the X-RateLimit headers show the closest limit. Null when no rule applies.
     */
    public evaluate(req: HttpRequest): RateLimitDecision | null {
        const now = Date.now();
        let mostRestrictive: RateLimitDecision | null = null;

        for (const rule of this._rules) {
            if (rule.applyIf && !rule.applyIf(req)) continue;

            const decision = this._evaluateRule(rule, req, now);

            if (!decision.allowed) {
                return decision;
            }

            if (mostRestrictive === null || decision.remaining < mostRestrictive.remaining) {
                mostRestrictive = decision;
            }
        }

        return mostRestrictive;
    }

    /**
     * Releases the cleanup timer. Call it on shutdown.
     */
    public destroy(): void {
        clearInterval(this._cleanupHandle);
    }

    private _evaluateRule(rule: RateLimitRule, req: HttpRequest, now: number): RateLimitDecision {
        const windowStart = now - rule.windowMs;
        const key = rule.keyResolver(req);

        const existing = this._store.get(key) ?? [];

        // Past the cap, keep only the most recent timestamps: they are the ones that still count.
        const inWindow = existing.length > MAX_TIMESTAMPS_PER_KEY
            ? existing.slice(-MAX_TIMESTAMPS_PER_KEY).filter(ts => ts > windowStart)
            : existing.filter(ts => ts > windowStart);

        if (inWindow.length >= rule.limit) {
            // A blocked request does not consume a slot.
            this._store.set(key, inWindow);

            const oldest = inWindow[0]!;
            const resetAt = oldest + rule.windowMs;

            return {
                allowed: false,
                limit: rule.limit,
                remaining: 0,
                resetUnixSeconds: Math.ceil(resetAt / 1000),
                retryAfterSeconds: Math.max(1, Math.ceil((resetAt - now) / 1000)),
            };
        }

        inWindow.push(now);
        this._store.set(key, inWindow);

        const oldest = inWindow[0]!;

        return {
            allowed: true,
            limit: rule.limit,
            remaining: rule.limit - inWindow.length,
            resetUnixSeconds: Math.ceil((oldest + rule.windowMs) / 1000),
        };
    }

    /**
     * Cleans the store in batches split by setImmediate so a large store does not block the event loop.
     * A key idle for longer than the largest window is expired for every rule.
     */
    private _cleanupAsync(): void {
        const now = Date.now();
        const keys = [...this._store.keys()];

        const processNextBatch = (index: number): void => {
            const end = Math.min(index + CLEANUP_BATCH_SIZE, keys.length);

            for (let i = index; i < end; i++) {
                const key = keys[i]!;
                const entries = this._store.get(key);

                if (!entries || entries.length === 0) {
                    this._store.delete(key);
                    continue;
                }

                const lastTimestamp = entries[entries.length - 1]!;
                if (now - lastTimestamp > this._maxWindowMs) {
                    this._store.delete(key);
                }
            }

            if (end < keys.length) {
                setImmediate(() => processNextBatch(end));
            }
        };

        processNextBatch(0);
    }
}