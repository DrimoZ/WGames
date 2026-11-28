import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { environmentConfigService } from "../config/environment.config.service";

// Format stocké : scrypt$N$r$p$keylen$salt$hash
// Tous les paramètres sont embarqués dans le hash pour permettre la migration des paramètres sans invalider les anciens hashs
const HASH_PREFIX = "scrypt";
const HASH_PARTS_COUNT = 7;

const PASSWORD_MIN_LENGTH = 12;
const PASSWORD_MAX_LENGTH = 128;

class PasswordService {

    // Life Cycle

    protected constructor() {}

    // Interface

    public async hashPassword(password: string): Promise<string> {
        this._assertPasswordPolicy(password);

        const { passwordHashKeylen, passwordScryptCost, passwordScryptBlockSize, passwordScryptParallelization } =
            environmentConfigService.authenticationConfig;

        const salt = randomBytes(16).toString("base64url");
        const hash = await this._scryptAsync(password, salt, passwordHashKeylen, {
            N: passwordScryptCost,
            r: passwordScryptBlockSize,
            p: passwordScryptParallelization,
        });

        return [
            HASH_PREFIX,
            passwordScryptCost,
            passwordScryptBlockSize,
            passwordScryptParallelization,
            passwordHashKeylen,
            salt,
            hash.toString("base64url"),
        ].join("$");
    }

    public async verifyPassword(password: string, storedHash: string): Promise<boolean> {
        const parts = storedHash.split("$");

        if (parts.length !== HASH_PARTS_COUNT || parts[0] !== HASH_PREFIX) return false;

        const [, rawCost, rawBlockSize, rawParallelization, rawKeylen, salt, rawHash] = parts;
        const cost           = Number(rawCost);
        const blockSize      = Number(rawBlockSize);
        const parallelization = Number(rawParallelization);
        const keylen         = Number(rawKeylen);

        if (
            !Number.isInteger(cost) || cost < 1 ||
            !Number.isInteger(blockSize) || blockSize < 1 ||
            !Number.isInteger(parallelization) || parallelization < 1 ||
            !Number.isInteger(keylen) || keylen < 1 ||
            !salt || !rawHash
        ) {
            return false;
        }

        const expected = Buffer.from(rawHash, "base64url");
        const actual   = await this._scryptAsync(password, salt, keylen, {
            N: cost,
            r: blockSize,
            p: parallelization,
        });

        // timingSafeEqual protège contre les timing attacks
        return expected.length === actual.length && timingSafeEqual(expected, actual);
    }

    /**
     * Vérifie un mot de passe contre un hash fictif.
     * Utilisé pour égaliser le temps de réponse quand le user n'existe pas,
     * pour éviter les timing attacks sur l'existence des comptes.
     */
    public async dummyVerify(): Promise<false> {
        // Hash fictif au bon format — génère une comparaison de durée identique
        await this.verifyPassword(
            "dummy-password-timing-equalization",
            "scrypt$16384$8$1$64$dummysaltdummysalt$dummyhashvaluefortimingprotection",
        );
        return false;
    }

    // Inner Work

    private _assertPasswordPolicy(password: string): void {
        if (password.length < PASSWORD_MIN_LENGTH || password.length > PASSWORD_MAX_LENGTH) {
            throw AppError.badRequest(
                `Password must be between ${PASSWORD_MIN_LENGTH} and ${PASSWORD_MAX_LENGTH} characters.`,
                "PASSWORD_POLICY_LENGTH",
            );
        }

        if (!/[a-z]/.test(password) || !/[A-Z]/.test(password) || !/[0-9]/.test(password)) {
            throw AppError.badRequest(
                "Password must include lowercase, uppercase, and numeric characters.",
                "PASSWORD_POLICY_COMPLEXITY",
            );
        }
    }

    private _scryptAsync(
        password: string,
        salt: string,
        keylen: number,
        options: { N: number; r: number; p: number },
    ): Promise<Buffer> {
        return new Promise((resolve, reject) => {
            scrypt(password, salt, keylen, options, (error, derivedKey) => {
                if (error) reject(error);
                else resolve(derivedKey);
            });
        });
    }

    // Instance

    private static _instance: PasswordService;

    public static getInstance(): PasswordService {
        if (!PasswordService._instance) {
            PasswordService._instance = new PasswordService();
        }

        return PasswordService._instance;
    }
}

export const passwordService = PasswordService.getInstance();

// Import en bas pour éviter la dépendance circulaire
// passwordService → AppError → (rien) — pas de circulaire ici en réalité
import { AppError } from "@wgames/shared";
