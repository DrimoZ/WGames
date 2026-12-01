import { HttpClient, HttpErrorResponse, type HttpInterceptorFn } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { catchError, from, switchMap, throwError } from 'rxjs';
import type { ReturnDto, UserDto, UserExportDto } from '@wgames/shared';
import { apiUrl, send } from './api';

type AuthSession = { user: UserDto; accessToken: string; expiresIn: number };
type Tokens = { accessToken: string; expiresIn: number };

/** Remembers that this browser signed in, so a guest never waits for a refresh call at startup. */
const SIGNED_IN_KEY = 'wgames.signedIn';

/**
 * The signed in player. The access token lives in memory only, the refresh token in an HttpOnly cookie:
 * neither can be read from storage by a page script.
 */
@Injectable({ providedIn: 'root' })
export class Auth {
  private readonly http = inject(HttpClient);
  private token: string | null = null;
  private refreshing: Promise<boolean> | null = null;

  readonly user = signal<UserDto | null>(null);

  get accessToken(): string | null {
    return this.token;
  }

  /** Reopens the session at startup, before the first game request. */
  async restore(): Promise<void> {
    if (!readSignedIn()) return;
    if (!(await this.refresh())) return;
    const user = await send(this.http.get<ReturnDto<UserDto>>(apiUrl('/auth/me'))).catch(
      () => null,
    );
    if (user) this.user.set(user);
    else this.close();
  }

  async login(email: string, password: string): Promise<void> {
    this.open(
      await send(
        this.http.post<ReturnDto<AuthSession>>(
          apiUrl('/auth/login'),
          { email, password },
          { withCredentials: true },
        ),
      ),
    );
  }

  /** A guest who registers keeps their games: the API upgrades the account behind the guest cookie. */
  async register(email: string, displayName: string, password: string): Promise<void> {
    this.open(
      await send(
        this.http.post<ReturnDto<AuthSession>>(
          apiUrl('/auth/register'),
          { email, displayName, password },
          { withCredentials: true },
        ),
      ),
    );
  }

  async logout(): Promise<void> {
    await send(
      this.http.post<ReturnDto<unknown>>(apiUrl('/auth/logout'), null, { withCredentials: true }),
    ).catch(() => undefined);
    this.close();
  }

  /** A new email also needs the password, and signs every device out, this one included. */
  async updateProfile(changes: {
    displayName?: string;
    email?: string;
    adsOff?: boolean;
    currentPassword?: string;
  }): Promise<void> {
    this.user.set(await send(this.http.patch<ReturnDto<UserDto>>(apiUrl('/users/me'), changes)));
  }

  /** Everything kept about the player: the right of access and portability. */
  exportData(): Promise<UserExportDto> {
    return send(this.http.get<ReturnDto<UserExportDto>>(apiUrl('/users/me/export')));
  }

  /** Signs every device out, this one included. */
  async changePassword(currentPassword: string, newPassword: string): Promise<void> {
    await send(
      this.http.patch<ReturnDto<unknown>>(apiUrl('/users/me/password'), {
        currentPassword,
        newPassword,
      }),
    );
  }

  async deleteAccount(currentPassword: string): Promise<void> {
    await send(
      this.http.delete<ReturnDto<unknown>>(apiUrl('/users/me'), { body: { currentPassword } }),
    );
    this.close();
  }

  /**
   * New access token from the refresh cookie. Parallel callers share one call: the API rotates the
   * refresh token and treats a second use of the old one as theft.
   */
  refresh(): Promise<boolean> {
    this.refreshing ??= this.rotate().finally(() => (this.refreshing = null));
    return this.refreshing;
  }

  /** Tried twice: when another tab rotated the shared cookie a moment before, the second try has the new one. */
  private async rotate(): Promise<boolean> {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const { accessToken } = await send(
          this.http.post<ReturnDto<Tokens>>(apiUrl('/auth/refresh'), null, {
            withCredentials: true,
          }),
        );
        this.token = accessToken;
        return true;
      } catch {
        // Retried once below, then the session is closed.
      }
    }
    this.close();
    return false;
  }

  private open(session: AuthSession): void {
    this.token = session.accessToken;
    this.user.set(session.user);
    writeSignedIn(true);
  }

  private close(): void {
    this.token = null;
    this.user.set(null);
    writeSignedIn(false);
  }
}

/**
 * Sends the access token to the API. An expired one is refreshed once and the request replayed;
 * if the session is gone the request goes again without it, as a guest.
 */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(Auth);
  const token = auth.accessToken;
  if (!token || !req.url.startsWith(apiUrl(''))) return next(req);

  const withToken = (value: string | null) =>
    value ? req.clone({ setHeaders: { Authorization: `Bearer ${value}` } }) : req;

  return next(withToken(token)).pipe(
    catchError((error: unknown) => {
      const expired = error instanceof HttpErrorResponse && error.status === 401;
      if (!expired || req.url.includes('/auth/')) return throwError(() => error);
      return from(auth.refresh()).pipe(switchMap(() => next(withToken(auth.accessToken))));
    }),
  );
};

function readSignedIn(): boolean {
  try {
    return localStorage.getItem(SIGNED_IN_KEY) === 'true';
  } catch {
    return false;
  }
}

function writeSignedIn(value: boolean): void {
  try {
    if (value) localStorage.setItem(SIGNED_IN_KEY, 'true');
    else localStorage.removeItem(SIGNED_IN_KEY);
  } catch {
    // Private mode: the session simply won't be restored after a reload.
  }
}
