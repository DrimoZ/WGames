import { randomUUID } from "crypto";

const REQUEST_ID_PATTERN = /^[A-Za-z0-9-]+$/;
const MAX_REQUEST_ID_LENGTH = 128;
const MIN_REQUEST_ID_LENGTH = 1;

export type RequestIdSource = "client" | "generated";

export type ResolvedRequestId = {
    id: string;
    source: RequestIdSource;
};

class IdService {
    

    public resolve(rawRequestId?: string): ResolvedRequestId {
        if (rawRequestId !== undefined) {
            const trimmed = rawRequestId.trim();
            if (this._isValidId(trimmed)) {
                return { id: trimmed, source: "client" };
            }
        }

        return { id: randomUUID(), source: "generated" };
    }

    private _isValidId(id: string): boolean {
        return (
            id.length >= MIN_REQUEST_ID_LENGTH &&
            id.length <= MAX_REQUEST_ID_LENGTH &&
            REQUEST_ID_PATTERN.test(id)
        );
    }
}

export const idService = new IdService();