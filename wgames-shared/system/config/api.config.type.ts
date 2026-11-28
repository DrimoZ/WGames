export type TrustedProxy = | { type: "ip"; value: string } | { type: "cidr"; value: string };

export type ApiConfig = {
    port: number;
    cors: {
        allowedOrigins: string[];
        allowCredentials: boolean;
    };
    rateLimit: {
        windowMs: number;
        maxRequests: number;
        skipSuccessfulRequests: boolean;
        trustedProxies: TrustedProxy[];
        authPathPrefix: string;
    };
};