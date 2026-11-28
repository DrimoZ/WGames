import { LogLevelEnum } from "@wgames/shared";
import { configService } from "../config/config.service";

class LoggerService {
    
    // Life Cycle

    protected constructor() {}

    // Interface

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
        if (!configService.isProduction()) {
            console.debug(
                this._formatMessage(LogLevelEnum.DEBUG, message, context),
            );
        }
    }

    // Inner work

    private _formatMessage(
        level: LogLevelEnum,
        message: string,
        context?: string,
    ): string {
        const timestamp = new Date().toISOString();

        return `[${timestamp}] [${level}]${context ? ` [${context}]` : ""} ${message}`;
    }

    // Instance

    private static _instance: LoggerService;

    public static getInstance(): LoggerService {
        if (!LoggerService._instance) {
            LoggerService._instance = new LoggerService();
        }

        return LoggerService._instance;
    }
}

export const loggerService = LoggerService.getInstance();