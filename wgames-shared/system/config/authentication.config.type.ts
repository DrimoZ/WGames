export type AuthenticationConfig = {
    jwtIssuer: string;
    jwtAudience: string;
    jwtSecret: string;
    accessTokenTtlSeconds: number;
    refreshTokenTtlSeconds: number;
    passwordHashKeylen: number;
    passwordScryptCost: number;
    passwordScryptBlockSize: number;
    passwordScryptParallelization: number;
};
