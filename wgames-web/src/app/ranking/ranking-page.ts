import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import type { Language, LeaderboardDto, LeaderboardPeriod } from '@wgames/shared';
import { Auth } from '../core/auth';
import { APP_LANGUAGE, LANGUAGE_NAMES } from '../core/language';
import { DailyRanking } from '../game/daily-ranking';
import { GameApi } from '../game/game-api';
import { messageFor } from '../game/game-view';
import { modeName } from '../game/modes';
import { Notice } from '../ui/notice/notice';

const DAILY_SLUGS = ['lexiq-daily-5', 'lexiq-daily-7'];

@Component({
  selector: 'wg-ranking-page',
  imports: [DailyRanking, Notice],
  templateUrl: './ranking-page.html',
  styleUrl: './ranking-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RankingPage {
  protected readonly auth = inject(Auth);
  private readonly api = inject(GameApi);

  protected readonly periods: { value: LeaderboardPeriod; label: string }[] = [
    { value: 'day', label: $localize`:@@ranking.day:Today` },
    { value: 'week', label: $localize`:@@ranking.week:Last 7 days` },
    { value: 'streak', label: $localize`:@@ranking.streak:Streaks` },
  ];
  protected readonly slugs = DAILY_SLUGS;
  protected readonly languages = Object.keys(LANGUAGE_NAMES) as Language[];
  protected readonly languageNames = LANGUAGE_NAMES;
  protected readonly modeName = modeName;

  protected readonly period = signal<LeaderboardPeriod>('day');
  protected readonly slug = signal(DAILY_SLUGS[0]!);
  protected readonly language = signal<Language>(inject(APP_LANGUAGE));
  protected readonly leaderboard = signal<LeaderboardDto | null>(null);
  protected readonly error = signal<string | null>(null);

  constructor() {
    effect(() => {
      const query = [this.slug(), this.language(), this.period()] as const;
      // Signing in or out changes who "me" is.
      this.auth.user();
      untracked(() => {
        this.error.set(null);
        this.api
          .leaderboard(...query)
          .then((leaderboard) => {
            // A slower answer to an older choice must not replace the current one.
            if (query.join() === [this.slug(), this.language(), this.period()].join()) {
              this.leaderboard.set(leaderboard);
            }
          })
          .catch((error: unknown) => this.error.set(messageFor(error)));
      });
    });
  }

  protected chooseLanguage(event: Event): void {
    this.language.set((event.target as HTMLSelectElement).value as Language);
  }
}
