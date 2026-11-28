export type ParseBooleanOptions = {
    raw?: string;
    fallback?: boolean;
};

export function parseBoolean({
    raw,
    fallback = false,
}: ParseBooleanOptions): boolean {
    if (!raw) {
        return fallback;
    }

    return raw === 'true';
}