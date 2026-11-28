import type { TrustedProxy } from "@wgames/shared";

/**
 * Parse un CIDR "a.b.c.d/prefix" en base numérique pour comparaison bit à bit.
 * Supporte uniquement IPv4 pour l'instant.
 */
function parseCidr(cidr: string): { base: number; mask: number } | null {
    const [ipPart, prefixPart] = cidr.split("/");
    if (!ipPart || !prefixPart) return null;

    const prefix = parseInt(prefixPart, 10);
    if (isNaN(prefix) || prefix < 0 || prefix > 32) return null;

    const base = ipToInt(ipPart);
    if (base === null) return null;

    const mask = prefix === 0 ? 0 : (~0 << (32 - prefix)) >>> 0;
    return { base: (base & mask) >>> 0, mask };
}

function ipToInt(ip: string): number | null {
    const parts = ip.split(".");
    if (parts.length !== 4) return null;

    let result = 0;
    for (const part of parts) {
        const byte = parseInt(part, 10);
        if (isNaN(byte) || byte < 0 || byte > 255) return null;
        result = (result << 8) | byte;
    }
    return result >>> 0;
}

/**
 * Détermine si une IP appartient à un range CIDR.
 */
function isIpInCidr(ip: string, cidr: string): boolean {
    const parsed = parseCidr(cidr);
    const ipInt = ipToInt(ip);
    if (!parsed || ipInt === null) return false;
    return ((ipInt & parsed.mask) >>> 0) === parsed.base;
}

/**
 * Vérifie si une IP est dans la liste des proxies de confiance.
 */
export function isTrustedProxy(ip: string, trustedProxies: TrustedProxy[]): boolean {
    for (const proxy of trustedProxies) {
        if (proxy.type === "ip" && proxy.value === ip) return true;
        if (proxy.type === "cidr" && isIpInCidr(ip, proxy.value)) return true;
    }
    return false;
}