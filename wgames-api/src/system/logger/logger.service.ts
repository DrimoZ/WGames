import { LogLevelEnum } from "@wgames/shared";
import { isProduction } from "../config/config";

class LoggerService {
    

    public info(message: string, context?: string): void {
        console.log(
            this._formatMessage(LogLevelEnum.INFO, message, context),
        );
    }

    public warn(message: string, context?: string): void {
        console.warn(
            this._formatMessage(LogLevelEnum.WARN, message, context),
        );
    }

    public error(
        message: string,
        error?: unknown,
        context?: string,
    ): void {
        console.error(
            this._formatMessage(LogLevelEnum.ERROR, message, context),
        );

        if (error) {
            console.error(error);
        }
    }

    public debug(message: string, context?: string): void {
        if (!isProduction()) {
            console.debug(
                this._formatMessage(LogLevelEnum.DEBUG, message, context),
            );
        }
    }

    private _formatMessage(
        level: LogLevelEnum,
        message: string,
        context?: string,
    ): string {
        const timestamp = new Date().toISOString();

        return `[${timestamp}] [${level}]${context ? ` [${context}]` : ""} ${message}`;
    }
}

export const loggerService = new LoggerService();