import { HttpErrorResponse } from '@angular/common/http';
import { firstValueFrom, type Observable } from 'rxjs';
import type { ReturnDto } from '@wgames/shared';
import { environment } from '../../environments/environment';

/** An error from the API, or NETWORK when it could not be reached. */
export class ApiError extends Error {
  constructor(
    readonly code: string,
    readonly details: Record<string, unknown> = {},
  ) {
    super(code);
  }
}

export function apiUrl(path: string): string {
  return environment.defaultApiBaseUrl + path;
}

/** The data of a successful response, or an ApiError. */
export async function send<T>(request: Observable<ReturnDto<T>>): Promise<T> {
  try {
    return (await firstValueFrom(request)).data!;
  } catch (error) {
    throw toApiError(error);
  }
}

function toApiError(error: unknown): ApiError {
  if (!(error instanceof HttpErrorResponse)) return new ApiError('UNKNOWN');
  if (error.status === 0) return new ApiError('NETWORK');
  const item = (error.error as ReturnDto<null> | null)?.errors?.[0];
  // A locked account says so, any other 429 is the request limit.
  if (error.status === 429 && item?.code !== 'ACCOUNT_LOCKED') return new ApiError('RATE_LIMITED');

  return new ApiError(item?.code ?? 'UNKNOWN', (item?.details as Record<string, unknown>) ?? {});
}
