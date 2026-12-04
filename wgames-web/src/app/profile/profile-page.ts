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
import { UserRoleEnum } from '@wgames/shared';
import type {
  CalendarDayDto,
  GameHistoryEntryDto,
  GameSessionStatus,
  GameStatsDto,
  Language,
} from '@wgames/shared';
import { accountMessage } from '../account/account-error';
import { SkinPicker } from './skin-picker';
import { Auth } from '../core/auth';
import { APP_LANGUAGE, LANGUAGE_NAMES } from '../core/language';
import { GameApi } from '../game/game-api';
import { GameStats } from '../game/game-stats';
import { modeName, SLUGS } from '../game/modes';
import { formatDuration } from '../tandem/tandem-view';
import { StreakBadges } from '../game/streak-badges';
import { Button } from '../ui/button/button';
import { Circled } from '../ui/circled/circled';
import { Notice } from '../ui/notice/notice';
import { Skeleton } from '../ui/skeleton/skeleton';

type Form = 'name' | 'verify' | 'email' | 'password' | 'export' | 'delete';

/** A day of the calendar: null before the 1st, so the 1st falls under its weekday. */
type CalendarCell = {
  day: number;
  dateKey: string;
  state: 'won' | 'lost' | 'missed' | 'future' | 'none';
  label: string;
  today: boolean;
} | null;

/** Calendar day in Paris, as YYYY-MM-DD: the words of the day change at midnight there. */
const parisKey = (date = new Date()) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(date);

@Component({
  selector: 'wg-profile-page',
  imports: [
    SkinPicker,
    Button,
    Circled,
    GameStats,
    NgTemplateOutlet,
    Notice,
    RouterLink,
    Skeleton,
    StreakBadges,
  ],
  templateUrl: './profile-page.html',
  styleUrl: './profile-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProfilePage {
  protected readonly auth = inject(Auth);
  private readonly api = inject(GameApi);
  private readonly router = inject(Router);
  private readonly appLanguage = inject(APP_LANGUAGE);

  protected readonly adminRole = UserRoleEnum.ADMIN;
  protected readonly slugs = [...SLUGS, 'alveo-daily', 'tandem-daily'];
  protected readonly languages = Object.keys(LANGUAGE_NAMES) as Language[];
  protected readonly languageNames = LANGUAGE_NAMES;
  protected readonly modeName = modeName;
  protected readonly duration = formatDuration;
  protected readonly weekdays = [...Array(7)].map((_, i) =>
    // 2024-01-01 was a Monday: the week starts on Monday, as in France.
    new Intl.DateTimeFormat(this.appLanguage, { weekday: 'narrow', timeZone: 'UTC' }).format(
      new Date(Date.UTC(2024, 0, 1 + i)),
    ),
  );

  protected readonly slug = signal<string>(SLUGS[0]);
  protected readonly language = signal<Language>(this.appLanguage);
  protected readonly stats = signal<GameStatsDto | null>(null);
  protected readonly daily = signal<GameStatsDto | null>(null);
  /** Badges count the best streak of any daily game, in the site's language. */
  protected readonly bestStreak = signal(0);
  protected readonly history = signal<GameHistoryEntryDto[] | null>(null);

  private readonly todayKey = parisKey();
  protected readonly month = signal(this.todayKey.slice(0, 7));
  private readonly calendarDays = signal<CalendarDayDto[]>([]);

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
  protected readonly winRate = computed(() => {
    const stats = this.daily();
    return stats?.played ? Math.round((stats.won / stats.played) * 100) : 0;
  });

  private readonly dayFormat = new Intl.DateTimeFormat(this.appLanguage, {
    day: 'numeric',
    month: 'short',
  });
  private readonly longDay = new Intl.DateTimeFormat(this.appLanguage, {
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  });

  protected readonly monthLabel = computed(() =>
    new Intl.DateTimeFormat(this.appLanguage, {
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    }).format(new Date(`${this.month()}-15T12:00:00Z`)),
  );
  protected readonly isCurrentMonth = computed(() => this.month() === this.todayKey.slice(0, 7));

  /** One cell per day; a day counts as found when either word of the day was found. */
  protected readonly cells = computed<CalendarCell[]>(() => {
    const [year, month] = this.month().split('-').map(Number) as [number, number];
    const offset = (new Date(Date.UTC(year, month - 1, 1)).getUTCDay() + 6) % 7;
    const length = new Date(Date.UTC(year, month, 0)).getUTCDate();
    const signedIn = this.auth.user() !== null;

    const byDay = new Map<string, GameSessionStatus[]>();
    for (const day of this.calendarDays()) {
      byDay.set(day.dateKey, [...(byDay.get(day.dateKey) ?? []), day.status]);
    }

    const cells: CalendarCell[] = Array(offset).fill(null);
    for (let day = 1; day <= length; day++) {
      const dateKey = `${this.month()}-${String(day).padStart(2, '0')}`;
      const statuses = byDay.get(dateKey) ?? [];
      // A guest has no calendar: no day is marked as missed.
      const state = statuses.includes('won')
        ? 'won'
        : statuses.some((status) => status === 'lost' || status === 'abandoned')
          ? 'lost'
          : dateKey > this.todayKey
            ? 'future'
            : dateKey === this.todayKey || statuses.length || !signedIn
              ? 'none'
              : 'missed';
      const date = this.longDay.format(new Date(`${dateKey}T12:00:00Z`));
      cells.push({
        day,
        dateKey,
        state,
        label: `${date}, ${STATE_LABELS[state]}`,
        today: dateKey === this.todayKey,
      });
    }
    return cells;
  });

  constructor() {
    // A guest reads their games as well: stats, calendar and history.
    effect(() => {
      this.auth.user();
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

    effect(() => {
      this.auth.user();
      const month = this.month();
      untracked(() => {
        this.api
          .calendar(this.appLanguage, month)
          .then((days) => {
            if (month === this.month()) this.calendarDays.set(days);
          })
          .catch(() => this.calendarDays.set([]));
      });
    });

    // Once per account: renaming it must not fetch everything again.
    const signedIn = computed(() => this.auth.user() !== null);
    effect(() => {
      signedIn();
      untracked(() => {
        Promise.all(
          ['lexiq-daily-5', 'lexiq-daily-7', 'alveo-daily', 'tandem-daily'].map((slug) =>
            this.api.stats(slug, this.appLanguage),
          ),
        )
          .then((all) => {
            this.daily.set(all[0]!);
            this.bestStreak.set(Math.max(...all.map((stats) => stats.bestStreak)));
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
    return this.dayFormat.format(new Date(entry.endedAt));
  }

  protected shiftMonth(step: number): void {
    const [year, month] = this.month().split('-').map(Number) as [number, number];
    const next = new Date(Date.UTC(year, month - 1 + step, 1));
    this.calendarDays.set([]);
    this.month.set(next.toISOString().slice(0, 7));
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
      await this.signInAgain(
        $localize`:@@profile.emailSaved:Email changed. Sign in with the new one`,
      );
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

  /** Saves the export as a JSON file, built in the page: nothing goes through another server. */
  protected downloadData(event: SubmitEvent): Promise<void> {
    return this.run(event, 'export', async () => {
      const data = await this.auth.exportData();
      const url = URL.createObjectURL(
        new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }),
      );
      const link = document.createElement('a');
      link.href = url;
      link.download = `wgames-${data.exportedAt.slice(0, 10)}.json`;
      link.click();
      URL.revokeObjectURL(url);
      return null;
    });
  }

  protected resendVerification(event: SubmitEvent): Promise<void> {
    return this.run(event, 'verify', async () => {
      await this.auth.sendVerification();
      return $localize`:@@profile.resent:Link sent. It works for 24 hours`;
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

const STATE_LABELS: Record<NonNullable<CalendarCell>['state'], string> = {
  won: $localize`:@@calendar.won:word found`,
  lost: $localize`:@@calendar.lost:word not found`,
  missed: $localize`:@@calendar.missed:not played`,
  future: $localize`:@@calendar.future:to come`,
  none: $localize`:@@calendar.none:not played yet`,
};
