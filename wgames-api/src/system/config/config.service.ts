import { NodeEnvEnum } from "@wgames/shared";
import { config as dotEnvConfig } from 'dotenv';

class ConfigService {

    private _dotenvLoaded = false;
    private _nodeEnv = NodeEnvEnum.DEV;
    private _initialized = false;

    protected constructor() {
        this._initialize();
    }

    public ensureStarted(): void {
        if (!this._initialized) {
            this._initialize();
        }
    }

    public isProduction(): boolean {
        return !this.isLocal() && this.nodeEnv === NodeEnvEnum.PROD;
    }

    public isDevelopment(): boolean {
        return !this.isLocal() && this.nodeEnv === NodeEnvEnum.DEV;
    }

    public isLocal(): boolean {
        return process.env.FORCE_LOCAL === "true";
    }

    private _initialize(): void {
        if (this._initialized) return;

        // A missing .env is expected in containers, variables are injected by the orchestrator.
        const dotenvResult = dotEnvConfig();

        if (dotenvResult.error) {
            console.warn(
                `[CONFIG] .env file could not be loaded: ${dotenvResult.error.message}. ` +
                "Falling back to system environment variables.",
            );
            this._dotenvLoaded = false;
        } else {
            console.info("[CONFIG] .env file loaded successfully.");
            this._dotenvLoaded = true;
        }

        this._nodeEnv = this._parseNodeEnv(process.env.NODE_ENV);
        this._initialized = true;
    }

    private _parseNodeEnv(rawNodeEnv?: string): NodeEnvEnum {
        if (!rawNodeEnv) {
            console.warn("[CONFIG] NODE_ENV is not set — defaulting to DEV.");
            return NodeEnvEnum.DEV;
        }

        // Older .env files say PRODUCTION: accepted, then written back lowercase so Express sees it too.
        const nodeEnv = rawNodeEnv.toLowerCase() as NodeEnvEnum;

        if (!Object.values(NodeEnvEnum).includes(nodeEnv)) {
            throw new Error(
                `[CONFIG] Invalid NODE_ENV value "${rawNodeEnv}". ` +
                `Allowed values: ${Object.values(NodeEnvEnum).join(", ")}.`,
            );
        }

        process.env.NODE_ENV = nodeEnv;
        return nodeEnv;
    }

    private static _instance: ConfigService;

    public static getInstance(): ConfigService {
        if (!ConfigService._instance) {
            ConfigService._instance = new ConfigService();
        }
        
        return ConfigService._instance;
    }

    public get dotenvLoaded(): boolean {
        return this._dotenvLoaded;
    }

    public get nodeEnv(): NodeEnvEnum {
        return this._nodeEnv ?? NodeEnvEnum.DEV;
    }
}

export const configService = ConfigService.getInstance();