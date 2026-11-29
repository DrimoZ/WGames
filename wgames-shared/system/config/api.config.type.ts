export type TrustedProxy = | { type: "ip"; value: string } | { type: "cidr"; value: string };

export type ApiConfig = {
    port: number;
    /** Where players play, shared links lead there. */
    webUrl: string;
    /** Public address of the API, /api/v1 included. Null: taken from each request. */
    publicUrl: string | null;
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