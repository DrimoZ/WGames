// Exact IP : "10.0.0.1" 
// CIDR : "10.0.0.0/8"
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