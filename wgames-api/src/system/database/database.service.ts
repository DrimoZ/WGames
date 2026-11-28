import { performance } from 'node:perf_hooks';
import { Pool, type PoolClient, type QueryResult, type QueryResultRow } from 'pg';
import { DatabaseStatus, RuntimeTarget } from '@wgames/shared';
import { environmentConfigService } from '../config/environment.config.service.js';
import { loggerService } from '../logger/logger.service.js';
import { migrationService } from './migration.service.js';
import { DatabaseConnectionError, DatabaseQueryError, DatabaseTransactionError, isRetryablePostgresError } from './database.errors.js';

class DatabaseService implements RuntimeTarget {

    // Properties

    private pool: Pool | null = null;
    private status: DatabaseStatus = { connected: false, attempted: false };

    // Lifecycle

    protected constructor() {}

    // Interface — RuntimeTarget

    public async start(): Promise<void> {
        if (this.status.connected) return;

        const dbConfig = environmentConfigService.databaseConfig;

        if (!dbConfig.canConfigureDatabase || !dbConfig.profile) {
            loggerService.warn('Database is not configured — skipping connection.', 'Database');
            this.status = {
                connected: false,
                attempted: true,
                reason: 'not_configured',
            };
            return;
        }

        try {
            await migrationService.migrateUp();
        } catch (error) {
            const message = error instanceof Error ? error.message : String(error);

            loggerService.error('Migration failed — database will not start.', error, 'Database');

            this.status = {
                connected: false,
                attempted: true,
                reason: 'migration_failed',
                error: message,
                failedAt: new Date(),
            };

            throw new DatabaseConnectionError(
                `Database startup aborted: ${message}`,
                error,
            );
        }

        this.pool = new Pool({
            connectionString: dbConfig.profile.url,
            min: dbConfig.poolMin,
            max: dbConfig.poolMax,
            statement_timeout: dbConfig.statementTimeoutMs,
            query_timeout: dbConfig.queryTimeoutMs,
            connectionTimeoutMillis: dbConfig.connectionTimeoutMs,
            idleTimeoutMillis: dbConfig.idleTimeoutMs,
            maxUses: dbConfig.maxUses,
            allowExitOnIdle: dbConfig.allowExitOnIdle,
            ssl: dbConfig.sslEnabled
                ? { rejectUnauthorized: dbConfig.sslRejectUnauthorized }
                : false,
            application_name: `wgames-api-${dbConfig.profile.target}`,
            keepAlive: true,
        });

        this.pool.on('error', (error: Error) => {
            loggerService.error('Unexpected PostgreSQL idle client error.', error, 'Database');
        });

        try {
            const client = await this.pool.connect();
            try {
                await client.query('SELECT 1 AS ok, NOW() AS now, current_database() AS database');
            } finally {
                client.release();
            }

            this.status = {
                connected: true,
                attempted: true,
                reason: 'connected',
                connectedAt: new Date(),
                profile: dbConfig.profile.label,
            };

            loggerService.info(`PostgreSQL pool ready on profile: ${dbConfig.profile.label}`, 'Database');
        } catch (error) {
            await this.pool.end().catch(() => {});
            this.pool = null;

            const message = error instanceof Error ? error.message : String(error);

            this.status = {
                connected: false,
                attempted: true,
                reason: 'connection_failed',
                error: message,
                failedAt: new Date(),
            };

            throw new DatabaseConnectionError(
                `Failed to initialize PostgreSQL pool on profile "${dbConfig.profile.label}": ${message}`,
                error,
            );
        }
    }

    public async stop(): Promise<void> {
        if (!this.pool) return;

        try {
            await this.pool.end();
        } catch (error) {
            loggerService.error('Error while ending PostgreSQL pool.', error, 'Database');
        } finally {
            this.pool = null;
            this.status = { connected: false, attempted: false };
            loggerService.info('PostgreSQL pool stopped.', 'Database');
        }
    }

    // Interface — Monitoring

    public isConnected(): boolean {
        return this.status.connected;
    }

    public getHealthSnapshot(): Record<string, unknown> {
        return {
            ...this.status,
            poolTotalCount: this.pool?.totalCount ?? null,
            poolIdleCount: this.pool?.idleCount ?? null,
            poolWaitingCount: this.pool?.waitingCount ?? null,
        };
    }

    // Interface — Queries

    public async query<T extends QueryResultRow = QueryResultRow>(
        sql: string,
        params: unknown[] = [],
    ): Promise<QueryResult<T>> {
        this._assertConnected();

        const dbConfig = environmentConfigService.databaseConfig;
        const canRetry = this._isReadOnlyQuery(sql);
        let attempt = 0;

        while (attempt <= dbConfig.maxRetries) {
            const start = performance.now();

            try {
                const result = await this.pool!.query<T>(sql, params);
                this._logSlowQuery(sql, performance.now() - start);
                return result;
            } catch (error) {
                this._logSlowQuery(sql, performance.now() - start);

                if (!canRetry || !isRetryablePostgresError(error) || attempt >= dbConfig.maxRetries) {
                    const sqlState = (error as { code?: string } | undefined)?.code;
                    throw new DatabaseQueryError('Database query execution failed.', error, sqlState);
                }

                attempt += 1;
                loggerService.warn(`Retrying read-only query (${attempt}/${dbConfig.maxRetries})...`, 'Database');
                await new Promise(resolve => setTimeout(resolve, 100 * attempt));
            }
        }

        throw new DatabaseQueryError('Database query execution failed after retries.');
    }

    public async withTransaction<T>(callback: (client: PoolClient) => Promise<T>): Promise<T> {
        this._assertConnected();

        const client = await this.pool!.connect();
        try {
            await client.query('BEGIN');
            const result = await callback(client);
            await client.query('COMMIT');
            return result;
        } catch (error) {
            await client.query('ROLLBACK').catch(() => {});
            throw new DatabaseTransactionError('Transaction failed and was rolled back.', error);
        } finally {
            client.release();
        }
    }

    // Inner Work

    private _assertConnected(): void {
        if (!this.pool || !this.status.connected) {
            const detail = !this.status.attempted
                ? 'Service was never started.'
                : this.status.reason === 'not_configured'
                    ? 'Database is not configured.'
                    : this.status.reason === 'connection_failed'
                        ? `Last error: ${this.status.error}`
                        : 'Unknown reason.';

            throw new DatabaseConnectionError(`Database is not connected. ${detail}`);
        }
    }

    private _isReadOnlyQuery(sql: string): boolean {
        const normalized = sql.trimStart().replace(/^\/\*[\s\S]*?\*\//, '').trimStart().toUpperCase();
        return normalized.startsWith('SELECT')
            || normalized.startsWith('WITH')
            || normalized.startsWith('SHOW')
            || normalized.startsWith('EXPLAIN');
    }

    private _logSlowQuery(sql: string, durationMs: number): void {
        const threshold = environmentConfigService.databaseConfig.slowQueryThresholdMs;
        if (durationMs <= threshold) return;

        loggerService.warn(
            `Slow query (${Math.round(durationMs)}ms > ${threshold}ms): ${this._compactSql(sql)}`,
            'Database',
        );
    }

    private _compactSql(sql: string): string {
        const compact = sql.replace(/\s+/g, ' ').trim();
        return compact.length > 500 ? `${compact.slice(0, 497)}...` : compact;
    }

    // Instance

    private static _instance: DatabaseService;

    public static getInstance(): DatabaseService {
        if (!DatabaseService._instance) {
            DatabaseService._instance = new DatabaseService();
        }
        
        return DatabaseService._instance;
    }
}

export const databaseService = DatabaseService.getInstance();