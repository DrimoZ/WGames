// Transient PostgreSQL errors that usually clear up on their own, safe to retry.
const RETRYABLE_PG_CODES = new Set([
    "40001", // serialization_failure
    "40P01", // deadlock_detected
    "53300", // too_many_connections
    "57P01", // admin_shutdown
    "57P02", // crash_shutdown
    "57P03", // cannot_connect_now
    "08000", // connection_exception
    "08001", // sqlclient_unable_to_establish_sqlconnection
    "08003", // connection_does_not_exist
    "08006", // connection_failure
]);

// Constraint violations are business errors, never retried.
export const PG_CONSTRAINT_CODES = {
    UNIQUE_VIOLATION:      "23505",
    FOREIGN_KEY_VIOLATION: "23503",
    NOT_NULL_VIOLATION:    "23502",
    CHECK_VIOLATION:       "23514",
} as const;

export type PgConstraintCode = typeof PG_CONSTRAINT_CODES[keyof typeof PG_CONSTRAINT_CODES];

export type DatabaseErrorType = "connection" | "query" | "transaction";

abstract class DatabaseError extends Error {
    public abstract readonly type: DatabaseErrorType;

    // Kept apart from the native Error.cause, which is only set when the cause is an Error.
    public readonly rootCause: unknown;

    protected constructor(message: string, rootCause?: unknown) {
        super(message, rootCause instanceof Error ? { cause: rootCause } : undefined);
        this.rootCause = rootCause;
    }
}

export class DatabaseConnectionError extends DatabaseError {
    public readonly type = "connection" as const;

    constructor(message: string, rootCause?: unknown) {
        super(message, rootCause);
        this.name = "DatabaseConnectionError";
    }
}

export class DatabaseQueryError extends DatabaseError {
    public readonly type = "query" as const;

    /**
     * PostgreSQL SQLSTATE, see https://www.postgresql.org/docs/current/errcodes-appendix.html
     */
    public readonly sqlState: string | undefined;

    public readonly isConstraintViolation: boolean;

    constructor(message: string, rootCause?: unknown, sqlState?: string) {
        super(message, rootCause);
        this.name = "DatabaseQueryError";
        this.sqlState = sqlState;
        this.isConstraintViolation = sqlState !== undefined &&
            Object.values(PG_CONSTRAINT_CODES).includes(sqlState as PgConstraintCode);
    }
}

export class DatabaseTransactionError extends DatabaseError {
    public readonly type = "transaction" as const;

    /**
     * SQLSTATE of the query that caused the rollback, so constraint violations inside
     * a transaction are still mapped by the error handler.
     */
    public readonly sqlState: string | undefined;
    public readonly isConstraintViolation: boolean;

    constructor(message: string, rootCause?: unknown) {
        super(message, rootCause);
        this.name = "DatabaseTransactionError";

        this.sqlState = rootCause instanceof DatabaseQueryError
            ? rootCause.sqlState
            : (rootCause as { code?: string } | undefined)?.code;

        this.isConstraintViolation = this.sqlState !== undefined &&
            Object.values(PG_CONSTRAINT_CODES).includes(this.sqlState as PgConstraintCode);
    }
}

export function isRetryablePostgresError(error: unknown): boolean {
    const code = (error as { code?: string } | undefined)?.code;
    return code !== undefined && RETRYABLE_PG_CODES.has(code);
}