import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { HttpClient } from '@angular/common/http';
import type { MonitorState, ReturnDto, StatusDto } from '@wgames/shared';
import { apiUrl, send } from '../core/api';
import { APP_LANGUAGE } from '../core/language';
import { Button } from '../ui/button/button';
import { Notice } from '../ui/notice/notice';

/** The page stays up to date by itself: the answer is cached for 30 seconds on the server. */
const REFRESH_MS = 60_000;

/** Whether the site and its parts are running, from the uptime monitor. */
@Component({
  selector: 'wg-status-page',
  imports: [Button, Notice],
  templateUrl: './status-page.html',
  styleUrl: './status-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StatusPage {
  private readonly http = inject(HttpClient);
  private readonly percentFormat = new Intl.NumberFormat(inject(APP_LANGUAGE), {
    maximumFractionDigits: 2,
  });

  protected readonly status = signal<StatusDto | null>(null);
  protected readonly failed = signal(false);
  protected readonly allUp = computed(
    () => this.status()?.monitors.every((monitor) => monitor.state === 'up') ?? false,
  );

  constructor() {
    this.load();
    const timer = setInterval(() => this.load(), REFRESH_MS);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }

  protected load(): void {
    send(this.http.get<ReturnDto<StatusDto>>(apiUrl('/status')))
      .then((status) => {
        this.status.set(status);
        this.failed.set(false);
      })
      .catch(() => this.failed.set(true));
  }

  protected percent(uptime: number): string {
    return this.percentFormat.format(uptime);
  }

  protected label(state: MonitorState): string {
    switch (state) {
      case 'up':
        return $localize`:@@status.up:Working`;
      case 'down':
        return $localize`:@@status.down:Down`;
      case 'maintenance':
        return $localize`:@@status.maintenance:Maintenance`;
      default:
        return $localize`:@@status.pending:Checking`;
    }
  }
}
