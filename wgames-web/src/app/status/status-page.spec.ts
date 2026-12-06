import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { apiUrl } from '../core/api';
import { APP_LANGUAGE } from '../core/language';
import { StatusPage } from './status-page';

describe('StatusPage', () => {
  function open() {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: APP_LANGUAGE, useValue: 'en' },
      ],
    });
    const backend = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(StatusPage);
    return { backend, fixture, page: fixture.nativeElement as HTMLElement };
  }

  async function settle(fixture: ReturnType<typeof open>['fixture']) {
    await new Promise((resolve) => setTimeout(resolve));
    fixture.detectChanges();
  }

  it('lists the monitors and says when one is down', async () => {
    const { backend, fixture, page } = open();
    backend.expectOne(apiUrl('/status')).flush({
      data: {
        monitors: [
          {
            name: 'Site',
            state: 'up',
            uptime: 100,
            history: ['down', 'up', 'up'],
            lastCheck: new Date().toISOString(),
          },
          { name: 'API', state: 'down', uptime: 94.12, history: ['up', 'down'], lastCheck: null },
        ],
        checkedAt: '',
      },
    });
    await settle(fixture);

    expect(page.querySelectorAll('li')).toHaveLength(2);
    expect(page.querySelector('.summary')?.classList).toContain('down');
    expect(page.textContent).toContain('94.12% over 24 hours');
    expect(page.querySelectorAll('.history i')).toHaveLength(5);
    expect(page.querySelector('.history')?.getAttribute('aria-label')).toBe(
      'Last 3 checks, 1 failed',
    );
    expect(page.querySelectorAll('.checked')).toHaveLength(1);
    expect(page.querySelector('.checked')?.textContent).toContain('now');
  });

  it('says so when the status cannot be read', async () => {
    const { backend, fixture, page } = open();
    backend.expectOne(apiUrl('/status')).flush({}, { status: 503, statusText: 'Unavailable' });
    await settle(fixture);

    expect(page.querySelector('wg-notice')).not.toBeNull();
    expect(page.querySelector('li')).toBeNull();
  });
});
