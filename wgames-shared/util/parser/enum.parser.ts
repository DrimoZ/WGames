export type ParseEnumOptions<T extends string> = {
    raw?: string;
    fallback: T;
    variable: string;
    allowedValues: readonly T[];
};

export function parseEnum<T extends string>({
    raw,
    fallback,
    variable,
    allowedValues,
}: ParseEnumOptions<T>): T {
    if (!raw) {
        return fallback;
    }

    if (!allowedValues.includes(raw as T)) {
        throw new Error(
            `Invalid ${variable} value "${raw}". Allowed values: ${allowedValues.join(', ')}.`,
        );
    }

    return raw as T;
}