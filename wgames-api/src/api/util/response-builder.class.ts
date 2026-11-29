import { ApiErrorItemDto, ApiMetaDto, ReturnDto } from "@wgames/shared";

const API_VERSION = "0.0.1";
class ApiResponseBuilder {
    public success<TData>(data: TData, requestId?: string): ReturnDto<TData> {
        return {
            status: "success",
            errors: [],
            data,
            meta: this._meta(requestId),
        };
    }

    public error(errors: ApiErrorItemDto[], requestId?: string): ReturnDto<null> {
        return {
            status: "error",
            errors,
            data: null,
            meta: this._meta(requestId),
        };
    }

    public authError(errors: ApiErrorItemDto[], requestId?: string): ReturnDto<null> {
        return {
            status: "auth_error",
            errors,
            data: null,
            meta: this._meta(requestId),
        };
    }

    private _meta(requestId?: string): ApiMetaDto {
        return {
            timestamp: new Date().toISOString(),
            requestId,
            version: API_VERSION,
            uptimeSeconds: Math.round(process.uptime()),
        };
    }
}

export const apiResponseBuilder = new ApiResponseBuilder();
