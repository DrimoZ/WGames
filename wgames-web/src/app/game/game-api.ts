import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom, type Observable } from 'rxjs';
import type { Language, ReturnDto, WordleSessionDto } from '@wgames/shared';
import { environment } from '../../environments/environment';

/** An error from the API, or NETWORK when it could not be reached. */
export class GameApiError extends Error {
  constructor(
    readonly code: string,
    readonly details: Record<string, unknown> = {},
  ) {
    super(code);
  }
}

@Injectable({ providedIn: 'root' })
export class GameApi {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = environment.defaultApiBaseUrl;

  /** Starts a game in a language, or resumes today's or the unfinished one. */
  start(slug: string, language: Language = 'fr'): Promise<WordleSessionDto> {
    return this.send(
      this.http.post<ReturnDto<WordleSessionDto>>(
        this.url(`/games/${slug}/sessions`),
        { language },
        { withCredentials: true },
      ),
    );
  }

  get(sessionId: string): Promise<WordleSessionDto> {
    return this.send(
      this.http.get<ReturnDto<WordleSessionDto>>(this.url(`/sessions/${sessionId}`), {
        withCredentials: true,
      }),
    );
  }

  guess(sessionId: string, guess: string): Promise<WordleSessionDto> {
    return this.send(
      this.http.post<ReturnDto<WordleSessionDto>>(
        this.url(`/sessions/${sessionId}/guesses`),
        { guess },
        { withCredentials: true },
      ),
    );
  }

  private url(path: string): string {
    return this.baseUrl + path;
  }

  private async send(request: Observable<ReturnDto<WordleSessionDto>>): Promise<WordleSessionDto> {
    try {
      return (await firstValueFrom(request)).data!;
    } catch (error) {
      throw toGameApiError(error);
    }
  }
}

function toGameApiError(error: unknown): GameApiError {
  if (!(error instanceof HttpErrorResponse)) return new GameApiError('UNKNOWN');
  if (error.status === 0) return new GameApiError('NETWORK');
  if (error.status === 429) return new GameApiError('RATE_LIMITED');

  const item = (error.error as ReturnDto<null> | null)?.errors?.[0];
  return new GameApiError(
    item?.code ?? 'UNKNOWN',
    (item?.details as Record<string, unknown>) ?? {},
  );
}
