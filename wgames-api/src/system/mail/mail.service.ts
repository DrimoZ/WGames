import nodemailer, { type Transporter } from "nodemailer";
import { loggerService } from "../logger/logger.service";

export type Mail = { to: string; subject: string; text: string };

/**
 * Sends through SMTP_URL (smtp://user:password@host:587) from MAIL_FROM. Without SMTP_URL, which the
 * config only allows outside production, the message is printed to the console instead.
 */
class MailService {
    private transport: Transporter | null | undefined;

    public async send(mail: Mail): Promise<void> {
        this.transport ??= process.env.SMTP_URL ? nodemailer.createTransport(process.env.SMTP_URL) : null;
        if (!this.transport) {
            loggerService.info(`[Mail] To ${mail.to}: ${mail.subject}\n${mail.text}`, "Mail");
            return;
        }
        await this.transport.sendMail({ from: process.env.MAIL_FROM, ...mail });
    }
}

export const mailService = new MailService();
