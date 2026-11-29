import { fileURLToPath } from 'node:url';
import { runner } from 'node-pg-migrate';
import { loggerService } from '../logger/logger.service.js';
import { environmentConfigService } from '../config/environment.config.service.js';

// Up to a minute: enough for another process to finish the migrations and the word import.
const LOCK_ATTEMPTS = 60;
const LOCK_RETRY_MS = 1_000;

export class MigrationError extends Error {
    constructor(message: string, public readonly rootCause: unknown) {
        super(message);
        this.name = 'MigrationError';
    }
}

class MigrationService {

    protected constructor() {}

    public async migrateUp(): Promise<void> {
        const dbConfig = environmentConfigService.databaseConfig;

        if (!dbConfig.canConfigureDatabase || !dbConfig.profile) {
            loggerService.warn('Database is not configured — skipping migrations.', 'Migration');
            return;
        }

        const { profile } = dbConfig;
        loggerService.info(`Running migrations on profile: ${profile.label}`, 'Migration');

        // Another process (a second instance, a words script) may hold the lock: wait for it, then run,
        // which does nothing when that process already applied everything.
        for (let attempt = 1; ; attempt++) {
            try {
                await runner({
                    databaseUrl: {
                        connectionString: profile.url,
                        ssl: dbConfig.sslEnabled
                            ? { rejectUnauthorized: dbConfig.sslRejectUnauthorized }
                            : false,
                    },
                    dir: fileURLToPath(new URL('./migrations', import.meta.url)),
                    direction: 'up',
                    migrationsTable: 'schema_migrations',
                    checkOrder: false,
                    createSchema: true,
                    noLock: false,
                    log: (message) => {
                        if (message.includes("Can't determine timestamp")) return;
                        loggerService.debug(message, 'Migration');
                    },
                });
                break;
            } catch (error) {
                const message = error instanceof Error ? error.message : String(error);
                if (!message.includes('Another migration is already running') || attempt >= LOCK_ATTEMPTS) {
                    throw new MigrationError(`Migration failed on profile "${profile.label}": ${message}`, error);
                }
                if (attempt === 1) loggerService.info('Another process is migrating, waiting for it.', 'Migration');
                await new Promise((resolve) => setTimeout(resolve, LOCK_RETRY_MS));
            }
        }

        loggerService.info(`Migrations applied on profile: ${profile.label}`, 'Migration');
    }

    private static _instance: MigrationService;

    public static getInstance(): MigrationService {
        if (!MigrationService._instance) {
            MigrationService._instance = new MigrationService();
        }

        return MigrationService._instance;
    }
}

export const migrationService = MigrationService.getInstance();
