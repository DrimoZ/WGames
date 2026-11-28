export type ParseIntegerOptions = {
    raw?: string;
    fallback: number;
    variable: string;
    min: number;
    max: number;
};

export function parseInteger({
    raw,
    fallback,
    variable,
    min,
    max,
}: ParseIntegerOptions): number {
    if (!raw) {
        return fallback;
    }

    const parsedValue = Number(raw);

    if (
        !Number.isInteger(parsedValue)
        || parsedValue < min
        || parsedValue > max
    ) {
        throw new Error(
            `${variable} must be an integer between ${min} and ${max}. Received: ${raw}`,
        );
    }

    return parsedValue;
}