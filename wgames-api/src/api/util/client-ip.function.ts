import type { TrustedProxy } from "@wgames/shared";
import { isTrustedProxy } from "./proxy-trust.function";
import { HttpRequest } from "./http.type";

// Never accepted as the client IP, even when forwarded by a trusted proxy.
const LOOPBACK_IPS = new Set(["127.0.0.1", "::1", "::ffff:127.0.0.1"]);

/**
 * Resolves the real client IP. X-Forwarded-For is only read when the socket is a trusted proxy.
 *
 * The chain is walked from the right because a client can prepend any IP it wants,
 * only the entries added by our own proxies can be trusted.
 */
export function resolveClientIp(req: HttpRequest, trustedProxies: TrustedProxy[]): string {
    const socketIp = req.socket.remoteAddress ?? "unknown";

    if (trustedProxies.length === 0 || !isTrustedProxy(socketIp, trustedProxies)) {
        return sanitizeIp(req.ip ?? socketIp);
    }

    const forwarded = req.headers["x-forwarded-for"];
    if (typeof forwarded !== "string") {
        return sanitizeIp(req.ip ?? socketIp);
    }

    const chain = forwarded.split(",").map(ip => ip.trim()).filter(Boolean);

    for (let i = chain.length - 1; i >= 0; i--) {
        const ip = chain[i]!;
        if (!isTrustedProxy(ip, trustedProxies) && !LOOPBACK_IPS.has(ip)) {
            return sanitizeIp(ip);
        }
    }

    // Every hop is a trusted proxy (internal traffic), fall back to the socket.
    return sanitizeIp(socketIp);
}

/**
 * Strips the IPv4-mapped IPv6 prefix: "::ffff:192.168.1.1" becomes "192.168.1.1".
 */
function sanitizeIp(ip: string): string {
    return ip.startsWith("::ffff:") ? ip.slice(7) : ip;
}