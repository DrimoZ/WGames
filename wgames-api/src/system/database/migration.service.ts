import { fileURLToPath } from 'node:url';
import { runner } from 'node-pg-migrate';
import { loggerService } from '../logger/logger.service.js';
import { environmentConfigService } from '../config/environment.config.service.js';

export class MigrationError extends Error {
    constructor(message: string, public readonly rootCause: unknown) {
        super(message);
        this.name = 'MigrationError';
    }
}

class MigrationService {

    // Life Cycle

    protected constructor() {}

    // Interface

    public async migrateUp(): Promise<void> {
        const dbConfig = environmentConfigService.databaseConfig;

        if (!dbConfig.canConfigureDatabase || !dbConfig.profile) {
            loggerService.warn('Database is not configured — skipping migrations.', 'Migration');
            return;
        }

        loggerService.info(`Running migrations on profile: ${dbConfig.profile.label}`, 'Migration');

        try {
            await runner({
                databaseUrl: {
                    connectionString: dbConfig.profile.url,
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
        } catch (error) {
            // On wrappe dans un MigrationError typé pour que databaseService
            // puisse mettre à jour son status avec la bonne raison
            throw new MigrationError(
                `Migration failed on profile "${dbConfig.profile.label}": ${error instanceof Error ? error.message : String(error)}`,
                error,
            );
        }

        loggerService.info(`Migrations applied on profile: ${dbConfig.profile.label}`, 'Migration');
    }


    // Instance

    private static _instance: MigrationService;

    public static getInstance(): MigrationService {
        if (!MigrationService._instance) {
            MigrationService._instance = new MigrationService();
        }
        
        return MigrationService._instance;
    }
}

export const migrationService = MigrationService.getInstance();