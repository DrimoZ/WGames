// Codes PostgreSQL retryables — erreurs transitoires qui peuvent se résoudre
// sans intervention, candidates à un retry automatique
const RETRYABLE_PG_CODES = new Set([
    "40001", // serialization_failure — conflit MVCC, retry immédiat possible
    "40P01", // deadlock_detected — postgres choisit une victime, retry possible
    "53300", // too_many_connections — pool saturé côté serveur
    "57P01", // admin_shutdown — redémarrage planifié
    "57P02", // crash_shutdown — crash inattendu, instance en recovery
    "57P03", // cannot_connect_now — instance en démarrage/recovery
    "08000", // connection_exception — erreur générique de connexion
    "08001", // sqlclient_unable_to_establish_sqlconnection
    "08003", // connection_does_not_exist
    "08006", // connection_failure — perte de connexion pendant la requête
]);

// Codes de violation de contrainte — erreurs métier, jamais retryables
export const PG_CONSTRAINT_CODES = {
    UNIQUE_VIOLATION:      "23505",
    FOREIGN_KEY_VIOLATION: "23503",
    NOT_NULL_VIOLATION:    "23502",
    CHECK_VIOLATION:       "23514",
} as const;

export type PgConstraintCode = typeof PG_CONSTRAINT_CODES[keyof typeof PG_CONSTRAINT_CODES];

// Type discriminant — permet au globalErrorHandler de switcher proprement
export type DatabaseErrorType = "connection" | "query" | "transaction";

abstract class DatabaseError extends Error {
    public abstract readonly type: DatabaseErrorType;

    // On passe rootCause explicitement pour ne pas entrer en conflit
    // avec la propriété native Error.cause (ES2022 / Node 16+)
    public readonly rootCause: unknown;

    protected constructor(message: string, rootCause?: unknown) {
        // On alimente aussi la propriété native pour les stack traces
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
     * Code d'erreur PostgreSQL (sqlState / SQLSTATE).
     * Voir : https://www.postgresql.org/docs/current/errcodes-appendix.html
     */
    public readonly sqlState: string | undefined;

    /**
     * True si le sqlState correspond à une violation de contrainte connue.
     * Utile pour le globalErrorHandler sans avoir à connaître les codes PG.
     */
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
     * sqlState propagé depuis l'erreur interne qui a causé le rollback.
     * Permet au globalErrorHandler de détecter les violations de contrainte
     * qui se produisent à l'intérieur d'une transaction.
     */
    public readonly sqlState: string | undefined;
    public readonly isConstraintViolation: boolean;

    constructor(message: string, rootCause?: unknown) {
        super(message, rootCause);
        this.name = "DatabaseTransactionError";

        // On remonte le sqlState depuis la cause si c'est une DatabaseQueryError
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