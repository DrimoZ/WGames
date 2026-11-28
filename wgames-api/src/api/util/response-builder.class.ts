import { ApiErrorItemDto, ApiMetaDto, ReturnDto } from "@wgames/shared";
import { metricsService } from '../../system/metrics/metrics.service'

const API_VERSION = "0.0.1";
class ApiResponseBuilder {

    // Life Cycle

    private constructor() {}

    // Interface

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

    // Inner work

    private _meta(requestId?: string): ApiMetaDto {
        return {
            timestamp: new Date().toISOString(),
            requestId,
            version: API_VERSION,
            uptimeSeconds: metricsService.appUptimeSeconds,
        };
    }

    // Instance

    private static _instance: ApiResponseBuilder;

    public static getInstance(): ApiResponseBuilder {
        if (!ApiResponseBuilder._instance) {
            ApiResponseBuilder._instance = new ApiResponseBuilder();
        }
        
        return ApiResponseBuilder._instance;
    }
}

export const apiResponseBuilder = ApiResponseBuilder.getInstance();
