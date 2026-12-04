import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  untracked,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';
import { DEFAULT_SKIN } from '@wgames/shared';
import { Auth } from './core/auth';
import { ConsentBanner } from './ads/consent-banner';
import { SettingsDialog } from './game/settings-dialog';
import { Today } from './game/today';

/**
 * The frame around every page: a top bar everywhere, and on phones a tab bar at the bottom.
 * The tab bar hides during a game, where the keyboard needs the room.
 */
@Component({
  selector: 'app-root',
  imports: [ConsentBanner, RouterLink, RouterLinkActive, RouterOutlet, SettingsDialog],
  templateUrl: './app.html',
  styleUrl: './app.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[attr.data-playing]': "inGame() ? '' : null" },
})
export class App {
  protected readonly auth = inject(Auth);
  protected readonly today = inject(Today);
  private readonly router = inject(Router);

  private readonly url = toSignal(
    this.router.events.pipe(
      filter((event) => event instanceof NavigationEnd),
      map((event) => event.urlAfterRedirects),
    ),
    { initialValue: this.router.url },
  );

  protected readonly inGame = computed(() => this.url().startsWith('/play/'));
  protected readonly initial = computed(
    () => this.auth.user()?.displayName.charAt(0).toUpperCase() ?? '',
  );
  protected readonly streak = computed(() => this.today.streak()?.currentStreak ?? 0);
  protected readonly streakLabel = computed(() =>
    this.streak() === 1
      ? $localize`:@@nav.streakOne:1-day streak`
      : $localize`:@@nav.streak:${this.streak()}:days:-day streak`,
  );

  constructor() {
    // Signing in or out changes whose games and streak these are.
    effect(() => {
      this.auth.user();
      untracked(() => this.today.refresh());
    });
    // The board skin follows the account, the default one for guests.
    effect(() => {
      document.documentElement.dataset['skin'] = this.auth.user()?.skin ?? DEFAULT_SKIN;
    });
  }

  /** Keyboard users jump over the header to the page itself. */
  protected skipToContent(event: Event): void {
    event.preventDefault();
    const main = document.querySelector('main');
    main?.setAttribute('tabindex', '-1');
    main?.focus();
  }

  /** Whatever page is open, it showed the account's data: start again as a guest. */
  protected async signOut(): Promise<void> {
    await this.auth.logout();
    location.reload();
  }
}
