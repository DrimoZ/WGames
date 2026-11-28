export type ParseRequiredStringOptions = {
    raw?: string;
    variable: string;
};

export function parseRequiredString({
    raw,
    variable,
}: ParseRequiredStringOptions): string {
    if (!raw || raw.trim().length === 0) {
        throw new Error(
            `${variable} is required.`,
        );
    }

    return raw;
}