import { NodeEnvEnum } from "@wgames/shared";
import { config as dotEnvConfig } from 'dotenv';

class ConfigService {

    // Properties

    private _dotenvLoaded = false;
    private _nodeEnv = NodeEnvEnum.DEV;
    private _initialized = false;

    // Life Cycle

    protected constructor() {
        this._initialize();
    }

    // Interface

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

    // Inner Work

    private _initialize(): void {
        if (this._initialized) return;

        // Tentative de chargement du .env
        // En prod Docker/K8s, l'échec est normal — les vars sont injectées par l'orchestrateur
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

        // NODE_ENV est lu depuis process.env quelle que soit la source
        // (fichier .env OU variable système — les deux sont valides)
        this._nodeEnv = this._parseNodeEnv(process.env.NODE_ENV);
        this._initialized = true;
    }

    private _parseNodeEnv(rawNodeEnv?: string): NodeEnvEnum {
        if (!rawNodeEnv) {
            console.warn("[CONFIG] NODE_ENV is not set — defaulting to DEV.");
            return NodeEnvEnum.DEV;
        }

        const isValid = Object.values(NodeEnvEnum).includes(rawNodeEnv as NodeEnvEnum);

        if (!isValid) {
            throw new Error(
                `[CONFIG] Invalid NODE_ENV value "${rawNodeEnv}". ` +
                `Allowed values: ${Object.values(NodeEnvEnum).join(", ")}.`,
            );
        }

        return rawNodeEnv as NodeEnvEnum;
    }

    // Instance

    private static _instance: ConfigService;

    public static getInstance(): ConfigService {
        if (!ConfigService._instance) {
            ConfigService._instance = new ConfigService();
        }
        
        return ConfigService._instance;
    }

    // Getters

    /**
     * Returns true if the .env file was loaded successfully, false otherwise.
     */
    public get dotenvLoaded(): boolean {
        return this._dotenvLoaded;
    }

    public get nodeEnv(): NodeEnvEnum {
        return this._nodeEnv ?? NodeEnvEnum.DEV;
    }
}

export const configService = ConfigService.getInstance();