export const isRecord = (value: unknown): value is Record<string, unknown> => {
    return typeof value === "object" && value !== null;
};

export const isNonEmptyString = (value: unknown): value is string => {
    return typeof value === "string" && value.trim().length > 0;
};

export const isNonNegativeNumber = (value: unknown): value is number => {
    return typeof value === "number" && Number.isFinite(value) && value >= 0;
};

export const isNonNegativeInteger = (value: unknown): value is number => {
    return Number.isInteger(value) && isNonNegativeNumber(value);
};

export const isIsoDateString = (value: unknown): value is string => {
    return isNonEmptyString(value) && !Number.isNaN(Date.parse(value));
};