import { createHash, randomBytes } from "node:crypto";
import { AppError, type Language } from "@wgames/shared";
import { config } from "../../../system/config/config";
import { loggerService } from "../../../system/logger/logger.service";
import { mailService } from "../../../system/mail/mail.service";
import { passwordService } from "../../../system/password/password.service";
import { userRepository } from "../user.repository";
import { emailTokenRepository, type EmailTokenPurpose } from "./email-token.repository";

const RESET_TTL_MS = 60 * 60_000;
const VERIFY_TTL_MS = 24 * 60 * 60_000;
const RESET_COOLDOWN_MS = 60_000;
const MAX_TRACKED = 10_000;

const MAILS: Record<Language, Record<EmailTokenPurpose, (link: string) => { subject: string; text: string }>> = {
    fr: {
        reset: (link) => ({
            subject: "Ton nouveau mot de passe WGames",
            text: `Pour choisir un nouveau mot de passe, ouvre ce lien dans l'heure :\n${link}\n\nSi tu n'as rien demandé, ignore ce message : ton mot de passe ne change pas.`,
        }),
        verify: (link) => ({
            subject: "Confirme ton adresse WGames",
            text: `Pour confirmer que cette adresse est bien la tienne, ouvre ce lien dans les 24 heures :\n${link}\n\nSi tu n'as pas de compte WGames, ignore ce message.`,
        }),
    },
    en: {
        reset: (link) => ({
            subject: "Your new WGames password",
            text: `To choose a new password, open this link within the hour:\n${link}\n\nIf you did not ask for it, ignore this message: your password stays the same.`,
        }),
        verify: (link) => ({
            subject: "Confirm your WGames email",
            text: `To confirm this address is yours, open this link within 24 hours:\n${link}\n\nIf you have no WGames account, ignore this message.`,
        }),
    },
};

/**
 * Links sent by email to reset a password or confirm an address. A link works once, for a limited
 * time, and only a hash of it is stored. It travels in the URL fragment so it never reaches a server log.
 */
class AccountEmailService {
    // ponytail: kept in memory on this instance, like the sign-in lock.
    private readonly lastReset = new Map<string, number>();

    /** Answers the same whether the account exists or not, and does not wait for the mail. */
    public async requestPasswordReset(email: string, language: Language): Promise<void> {
        const row = await userRepository.findByEmailWithPassword(email.trim().toLowerCase());
        if (!row || row.role === "GUEST") return;

        // One link a minute per address, or anyone could fill the inbox of someone else from many IPs.
        const now = Date.now();
        if (now - (this.lastReset.get(row.id) ?? 0) < RESET_COOLDOWN_MS) return;
        if (this.lastReset.size >= MAX_TRACKED) this.lastReset.clear();
        this.lastReset.set(row.id, now);

        void this._send(row.id, row.email, "reset", language);
    }

    /** Signs every device out. Following the link also proves the address. */
    public async resetPassword(token: string, password: string): Promise<void> {
        // Hashed first: a password the policy refuses must not use up the link.
        const passwordHash = await passwordService.hashPassword(password);
        const used = await emailTokenRepository.consume(hash(token), "reset");
        if (!used) throw AppError.badRequest("This link has expired or was already used.", "INVALID_LINK");

        await userRepository.update(used.user_id, { passwordHash });
        await userRepository.invalidateTokensForUser(used.user_id);
        await userRepository.markEmailVerified(used.user_id, used.email);
    }

    public sendVerification(userId: string, email: string, language: Language): void {
        void this._send(userId, email, "verify", language);
    }

    public async verifyEmail(token: string): Promise<void> {
        const used = await emailTokenRepository.consume(hash(token), "verify");
        // The address may have changed since the link was sent: it no longer proves anything then.
        if (!used || !(await userRepository.markEmailVerified(used.user_id, used.email))) {
            throw AppError.badRequest("This link has expired or was already used.", "INVALID_LINK");
        }
    }

    private async _send(userId: string, email: string, purpose: EmailTokenPurpose, language: Language): Promise<void> {
        try {
            const token = randomBytes(32).toString("base64url");
            const ttl = purpose === "reset" ? RESET_TTL_MS : VERIFY_TTL_MS;
            await emailTokenRepository.create({ userId, purpose, tokenHash: hash(token), email, expiresAt: new Date(Date.now() + ttl) });

            const page = purpose === "reset" ? "reset-password" : "verify-email";
            await mailService.send({ to: email, ...MAILS[language][purpose](`${config.api.webUrl}/${page}#token=${token}`) });
        } catch (error) {
            loggerService.error(`[Mail] Could not send the ${purpose} email.`, error, "Mail");
        }
    }
}

function hash(token: string): string {
    return createHash("sha256").update(token).digest("hex");
}

export const accountEmailService = new AccountEmailService();
