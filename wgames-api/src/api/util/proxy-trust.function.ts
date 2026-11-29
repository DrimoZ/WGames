import type { TrustedProxy } from "@wgames/shared";

/**
 * Parses an "a.b.c.d/prefix" CIDR. IPv4 only.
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

function isIpInCidr(ip: string, cidr: string): boolean {
    const parsed = parseCidr(cidr);
    const ipInt = ipToInt(ip);
    if (!parsed || ipInt === null) return false;
    return ((ipInt & parsed.mask) >>> 0) === parsed.base;
}

export function isTrustedProxy(ip: string, trustedProxies: TrustedProxy[]): boolean {
    // A dual-stack server sees an IPv4 peer as ::ffff:a.b.c.d.
    ip = ip.replace(/^::ffff:/i, "");
    for (const proxy of trustedProxies) {
        if (proxy.type === "ip" && proxy.value === ip) return true;
        if (proxy.type === "cidr" && isIpInCidr(ip, proxy.value)) return true;
    }
    return false;
}