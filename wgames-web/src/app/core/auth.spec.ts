import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { apiUrl } from './api';
import { Auth, authInterceptor } from './auth';
import { APP_LANGUAGE } from './language';

const user = {
  id: 'u1',
  email: 'a@b.c',
  displayName: 'Ada',
  role: 'USER',
  createdAt: '',
  updatedAt: '',
};

describe('authInterceptor', () => {
  let http: HttpClient;
  let backend: HttpTestingController;
  let auth: Auth;

  async function signIn(): Promise<void> {
    const login = auth.login('a@b.c', 'pw');
    backend
      .expectOne(apiUrl('/auth/login'))
      .flush({ data: { user, accessToken: 'old', expiresIn: 900 } });
    await login;
  }

  function stats() {
    return firstValueFrom(http.get(apiUrl('/games/lexiq-daily-5/stats')));
  }

  const expired = { status: 401, statusText: 'Unauthorized' };
  const flushAsync = () => new Promise((resolve) => setTimeout(resolve));

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        { provide: APP_LANGUAGE, useValue: 'en' },
      ],
    });
    http = TestBed.inject(HttpClient);
    backend = TestBed.inject(HttpTestingController);
    auth = TestBed.inject(Auth);
  });

  afterEach(() => backend.verify());

  it('sends the access token to the API', async () => {
    await signIn();
    const reply = stats();
    const request = backend.expectOne(apiUrl('/games/lexiq-daily-5/stats'));
    expect(request.request.headers.get('Authorization')).toBe('Bearer old');
    request.flush({ data: 1 });
    await reply;
  });

  it('refreshes an expired token once for parallel requests, then replays them', async () => {
    await signIn();
    const first = stats();
    const second = stats();

    for (const request of backend.match(apiUrl('/games/lexiq-daily-5/stats')))
      request.flush(null, expired);
    await flushAsync();
    backend
      .expectOne(apiUrl('/auth/refresh'))
      .flush({ data: { accessToken: 'new', expiresIn: 900 } });
    await flushAsync();

    const replays = backend.match(apiUrl('/games/lexiq-daily-5/stats'));
    expect(replays.length).toBe(2);
    for (const replay of replays) {
      expect(replay.request.headers.get('Authorization')).toBe('Bearer new');
      replay.flush({ data: 1 });
    }
    await Promise.all([first, second]);
  });

  it('tries the refresh again when another tab rotated the cookie first', async () => {
    await signIn();
    const reply = stats();

    backend.expectOne(apiUrl('/games/lexiq-daily-5/stats')).flush(null, expired);
    await flushAsync();
    backend.expectOne(apiUrl('/auth/refresh')).flush(null, expired);
    await flushAsync();
    backend
      .expectOne(apiUrl('/auth/refresh'))
      .flush({ data: { accessToken: 'new', expiresIn: 900 } });
    await flushAsync();

    const replay = backend.expectOne(apiUrl('/games/lexiq-daily-5/stats'));
    expect(replay.request.headers.get('Authorization')).toBe('Bearer new');
    replay.flush({ data: 1 });
    await reply;
    expect(auth.user()).not.toBeNull();
  });

  it('signs out and plays as a guest when the session is gone', async () => {
    await signIn();
    const reply = stats();

    backend.expectOne(apiUrl('/games/lexiq-daily-5/stats')).flush(null, expired);
    await flushAsync();
    // Tried twice, another tab may have just rotated the cookie.
    backend.expectOne(apiUrl('/auth/refresh')).flush(null, expired);
    await flushAsync();
    backend.expectOne(apiUrl('/auth/refresh')).flush(null, expired);
    await flushAsync();

    const replay = backend.expectOne(apiUrl('/games/lexiq-daily-5/stats'));
    expect(replay.request.headers.has('Authorization')).toBe(false);
    replay.flush({ data: 1 });
    await reply;
    expect(auth.user()).toBeNull();
  });
});
