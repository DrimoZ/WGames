import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import type { GameHistoryEntryDto, GameStatsDto, Language } from '@wgames/shared';
import { accountMessage } from '../account/account-error';
import { Auth } from '../core/auth';
import { APP_LANGUAGE, LANGUAGE_NAMES } from '../core/language';
import { GameApi } from '../game/game-api';
import { GameStats } from '../game/game-stats';
import { modeName, SLUGS } from '../game/modes';
import { StreakBadges } from '../game/streak-badges';
import { Button } from '../ui/button/button';
import { Notice } from '../ui/notice/notice';

type Form = 'name' | 'email' | 'password' | 'delete';

@Component({
  selector: 'wg-profile-page',
  imports: [Button, GameStats, NgTemplateOutlet, Notice, RouterLink, StreakBadges],
  templateUrl: './profile-page.html',
  styleUrl: './profile-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProfilePage {
  protected readonly auth = inject(Auth);
  private readonly api = inject(GameApi);
  private readonly router = inject(Router);
  private readonly appLanguage = inject(APP_LANGUAGE);

  protected readonly slugs = SLUGS;
  protected readonly languages = Object.keys(LANGUAGE_NAMES) as Language[];
  protected readonly languageNames = LANGUAGE_NAMES;
  protected readonly modeName = modeName;

  protected readonly slug = signal<string>(SLUGS[0]);
  protected readonly language = signal<Language>(this.appLanguage);
  protected readonly stats = signal<GameStatsDto | null>(null);
  protected readonly daily = signal<GameStatsDto | null>(null);
  /** Badges count the best streak of either word of the day, in the site's language. */
  protected readonly bestStreak = signal(0);
  protected readonly history = signal<GameHistoryEntryDto[] | null>(null);

  protected readonly busy = signal<Form | null>(null);
  protected readonly feedback = signal<{ form: Form; error: boolean; text: string } | null>(null);

  protected readonly initial = computed(
    () => this.auth.user()?.displayName.charAt(0).toUpperCase() ?? '',
  );
  protected readonly memberSince = computed(() => {
    const user = this.auth.user();
    if (!user) return '';
    const date = new Intl.DateTimeFormat(this.appLanguage, { month: 'long', year: 'numeric' });
    return date.format(new Date(user.createdAt));
  });

  private readonly day = new Intl.DateTimeFormat(this.appLanguage, {
    day: 'numeric',
    month: 'short',
  });

  constructor() {
    effect(() => {
      if (!this.auth.user()) return;
      const slug = this.slug();
      const language = this.language();
      untracked(() => {
        this.stats.set(null);
        this.api
          .stats(slug, language)
          .then((stats) => this.stats.set(stats))
          .catch(() => undefined);
      });
    });

    // Once per account: renaming it must not fetch everything again.
    const signedIn = computed(() => this.auth.user() !== null);
    effect(() => {
      if (!signedIn()) return;
      untracked(() => {
        Promise.all(['lexiq-daily-5', 'lexiq-daily-7'].map((slug) => this.api.stats(slug, this.appLanguage)))
          .then(([five, seven]) => {
            this.daily.set(five!);
            this.bestStreak.set(Math.max(five!.bestStreak, seven!.bestStreak));
          })
          .catch(() => undefined);
        this.api
          .history()
          .then((history) => this.history.set(history))
          .catch(() => this.history.set([]));
      });
    });
  }

  protected dayOf(entry: GameHistoryEntryDto): string {
    return this.day.format(new Date(entry.endedAt));
  }

  protected chooseLanguage(event: Event): void {
    this.language.set((event.target as HTMLSelectElement).value as Language);
  }

  protected saveName(event: SubmitEvent): Promise<void> {
    const form = new FormData(event.target as HTMLFormElement);
    return this.run(event, 'name', async () => {
      await this.auth.updateProfile({ displayName: String(form.get('displayName')) });
      return $localize`:@@profile.nameSaved:Name saved`;
    });
  }

  protected saveEmail(event: SubmitEvent): Promise<void> {
    const form = new FormData(event.target as HTMLFormElement);
    return this.run(event, 'email', async () => {
      await this.auth.updateProfile({
        email: String(form.get('email')),
        currentPassword: String(form.get('currentPassword')),
      });
      await this.signInAgain($localize`:@@profile.emailSaved:Email changed. Sign in with the new one`);
      return null;
    });
  }

  protected savePassword(event: SubmitEvent): Promise<void> {
    const form = new FormData(event.target as HTMLFormElement);
    return this.run(event, 'password', async () => {
      await this.auth.changePassword(
        String(form.get('currentPassword')),
        String(form.get('newPassword')),
      );
      await this.signInAgain($localize`:@@profile.passwordSaved:Password changed. Sign in again`);
      return null;
    });
  }

  protected deleteAccount(event: SubmitEvent): Promise<void> {
    const form = new FormData(event.target as HTMLFormElement);
    return this.run(event, 'delete', async () => {
      await this.auth.deleteAccount(String(form.get('currentPassword')));
      // Start over as a new guest, with nothing of the account left in memory.
      location.assign('/');
      return null;
    });
  }

  /** The API signed every device out: say so on the sign in page. */
  private async signInAgain(notice: string): Promise<void> {
    await this.auth.logout();
    await this.router.navigateByUrl('/login', { state: { notice } });
  }

  private async run(event: SubmitEvent, form: Form, action: () => Promise<string | null>) {
    event.preventDefault();
    this.busy.set(form);
    this.feedback.set(null);
    try {
      const done = await action();
      if (done) this.feedback.set({ form, error: false, text: done });
    } catch (error) {
      this.feedback.set({ form, error: true, text: accountMessage(error) });
    } finally {
      this.busy.set(null);
    }
  }
}
