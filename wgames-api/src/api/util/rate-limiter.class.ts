import { HttpRequest } from "./http.type";
import { RateLimitDecision, RateLimitRule } from "./rate-limit-rule.type";
import { RateLimitStore } from "./rate-limit-store.class";

// Cap absolu : jamais plus de N timestamps stockés par clé, même en cas de flood intense
const MAX_TIMESTAMPS_PER_KEY = 10_000;

// Taille max des batches de cleanup pour ne pas saturer la boucle événementielle
const CLEANUP_BATCH_SIZE = 500;

export class RateLimiter {

    // Properties

    private readonly _cleanupHandle: NodeJS.Timeout;
    private readonly _maxWindowMs: number;

    // Life Cycle

    constructor(
        private readonly _store: RateLimitStore,
        private readonly _rules: RateLimitRule[],
        cleanupIntervalMs = 60_000,
    ) {
        if (_rules.length === 0) {
            throw new Error("[RateLimiter] At least one rule must be provided.");
        }

        // Précalculé une fois — utilisé comme TTL dans le cleanup
        this._maxWindowMs = Math.max(..._rules.map(r => r.windowMs));

        this._cleanupHandle = setInterval(() => this._cleanupAsync(), cleanupIntervalMs);
        this._cleanupHandle.unref();
    }

    // Interface

    /**
     * Évalue toutes les règles applicables à la requête.
     *
     * - Si une règle bloque : retourne immédiatement la décision de blocage.
     * - Si plusieurs règles autorisent : retourne la plus contraignante (remaining le plus bas),
     *   pour que les headers X-RateLimit reflètent la limite la plus proche.
     * - Si aucune règle ne s'applique : retourne null (pas de rate limiting sur cette requête).
     */
    public evaluate(req: HttpRequest): RateLimitDecision | null {
        const now = Date.now();
        let mostRestrictive: RateLimitDecision | null = null;

        for (const rule of this._rules) {
            if (rule.applyIf && !rule.applyIf(req)) continue;

            const decision = this._evaluateRule(rule, req, now);

            if (!decision.allowed) {
                return decision; // Court-circuit : première règle bloquante gagne
            }

            if (mostRestrictive === null || decision.remaining < mostRestrictive.remaining) {
                mostRestrictive = decision;
            }
        }

        return mostRestrictive;
    }

    /**
     * Libère le timer de cleanup. Doit être appelé au shutdown de l'application.
     */
    public destroy(): void {
        clearInterval(this._cleanupHandle);
    }

    // Inner Work

    private _evaluateRule(rule: RateLimitRule, req: HttpRequest, now: number): RateLimitDecision {
        const windowStart = now - rule.windowMs;
        const key = rule.keyResolver(req);

        const existing = this._store.get(key) ?? [];

        // 1. Purge les timestamps hors fenêtre
        // 2. Cap anti-flood : si un client a spammé au-delà du cap, on tronque par la droite
        //    (on garde les plus récents, qui sont les plus contraignants)
        const inWindow = existing.length > MAX_TIMESTAMPS_PER_KEY
            ? existing.slice(-MAX_TIMESTAMPS_PER_KEY).filter(ts => ts > windowStart)
            : existing.filter(ts => ts > windowStart);

        if (inWindow.length >= rule.limit) {
            // Fenêtre pleine — on persiste l'état nettoyé SANS push du timestamp actuel
            // (la requête est bloquée, elle ne doit pas consommer un slot)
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
     * Nettoyage par batch asynchrone (via setImmediate entre chaque batch).
     * Évite de bloquer la boucle événementielle sur un store de grande taille.
     *
     * TTL = maxWindowMs des règles : une clé inactive depuis plus longtemps que
     * la plus grande fenêtre configurée est garantie d'être expirée dans toutes les règles.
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