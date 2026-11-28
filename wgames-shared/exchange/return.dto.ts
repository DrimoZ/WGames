export type ReturnDto<TData> = {
    status: "success" | "error" | "auth_error";
    errors: ApiErrorItemDto[];
    data: TData | null;
    meta: ApiMetaDto;
};

export type ApiErrorItemDto = {
    code: string;
    message: string;
    details?: unknown;
};

export type ApiMetaDto = {
    timestamp: string;
    requestId?: string;
    version: string;
    uptimeSeconds?: number;
};