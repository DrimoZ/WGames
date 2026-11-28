import type { TrustedProxy } from "@wgames/shared";
import { isTrustedProxy } from "./proxy-trust.function";
import { HttpRequest } from "./http.type";

// IPs de loopback — jamais acceptées comme IP cliente réelle même si elles viennent d'un proxy de confiance
const LOOPBACK_IPS = new Set(["127.0.0.1", "::1", "::ffff:127.0.0.1"]);

/**
 * Résout l'IP réelle du client de manière sécurisée.
 *
 * Stratégie :
 * 1. Si la connexion entrante vient d'un proxy de confiance, on lit X-Forwarded-For
 *    et on remonte la chaîne jusqu'à trouver la première IP non-trustée (= le vrai client).
 * 2. Sinon, on retourne directement l'IP socket — non-spoofable.
 *
 * Pourquoi remonter la chaîne et pas juste prendre le premier X-Forwarded-For ?
 * Parce que X-Forwarded-For peut contenir plusieurs IPs : "clientIp, proxy1, proxy2".
 * Un attaquant peut injecter une fausse IP en tête de liste. On remonte donc depuis
 * la droite (IPs ajoutées par nos proxies de confiance) jusqu'à trouver l'IP cliente réelle.
 */
export function resolveClientIp(req: HttpRequest, trustedProxies: TrustedProxy[]): string {
    const socketIp = req.socket.remoteAddress ?? "unknown";

    if (trustedProxies.length === 0 || !isTrustedProxy(socketIp, trustedProxies)) {
        // Pas de proxy de confiance ou connexion directe : IP socket = IP cliente
        return sanitizeIp(req.ip ?? socketIp);
    }

    const forwarded = req.headers["x-forwarded-for"];
    if (typeof forwarded !== "string") {
        return sanitizeIp(req.ip ?? socketIp);
    }

    // On parse toute la chaîne et on remonte depuis la droite pour trouver la première IP non-trustée
    const chain = forwarded.split(",").map(ip => ip.trim()).filter(Boolean);

    for (let i = chain.length - 1; i >= 0; i--) {
        const ip = chain[i]!;
        if (!isTrustedProxy(ip, trustedProxies) && !LOOPBACK_IPS.has(ip)) {
            return sanitizeIp(ip);
        }
    }

    // Toute la chaîne est composée de proxies de confiance (setup interne) — on prend le socket
    return sanitizeIp(socketIp);
}

/**
 * Retire le préfixe IPv6-mapped IPv4 "::ffff:" pour normaliser les IPs.
 * "::ffff:192.168.1.1" → "192.168.1.1"
 */
function sanitizeIp(ip: string): string {
    return ip.startsWith("::ffff:") ? ip.slice(7) : ip;
}