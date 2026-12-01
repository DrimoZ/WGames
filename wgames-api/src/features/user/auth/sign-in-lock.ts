import { loggerService } from "../../../system/logger/logger.service";

/** 10 failures within 15 minutes lock the email for 15 minutes, whatever the IP: CNIL deliberation 2022-100. */
export const MAX_FAILURES = 10;
export const WINDOW_MS = 15 * 60_000;
const MAX_TRACKED = 10_000;

type Entry = { failures: number; since: number; lockedUntil: number };

/**
 * Failed sign-ins per email, unknown ones included so a lock does not reveal which accounts exist.
 * ponytail: kept in memory on this instance, a shared store if the API ever runs on several.
 */
export class SignInLock {
    private readonly entries = new Map<string, Entry>();

    constructor(private readonly now: () => number = Date.now) {}

    public isLocked(email: string): boolean {
        return (this.entries.get(email)?.lockedUntil ?? 0) > this.now();
    }

    public fail(email: string): void {
        const now = this.now();
        if (this.entries.size >= MAX_TRACKED) this._forgetOld(now);

        const entry = this.entries.get(email);
        const fresh = entry && now - entry.since < WINDOW_MS ? entry : { failures: 0, since: now, lockedUntil: 0 };
        fresh.failures++;
        if (fresh.failures >= MAX_FAILURES) {
            fresh.lockedUntil = now + WINDOW_MS;
            fresh.failures = 0;
            fresh.since = now;
            loggerService.warn(`Sign-in locked for ${WINDOW_MS / 60_000} minutes after ${MAX_FAILURES} failures.`, "Auth");
        }
        this.entries.set(email, fresh);
    }

    public clear(email: string): void {
        this.entries.delete(email);
    }

    private _forgetOld(now: number): void {
        for (const [email, entry] of this.entries) {
            if (entry.lockedUntil <= now && now - entry.since >= WINDOW_MS) this.entries.delete(email);
        }
    }
}

export const signInLock = new SignInLock();
