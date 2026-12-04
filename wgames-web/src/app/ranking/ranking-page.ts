import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import type {
  Language,
  LeaderboardDto,
  LeaderboardEntryDto,
  LeaderboardPeriod,
} from '@wgames/shared';
import { Auth } from '../core/auth';
import { APP_LANGUAGE, LANGUAGE_NAMES } from '../core/language';
import { GameApi } from '../game/game-api';
import { messageFor } from '../game/game-view';
import { modeName } from '../game/modes';
import { Button } from '../ui/button/button';
import { Notice } from '../ui/notice/notice';
import { Skeleton } from '../ui/skeleton/skeleton';

const DAILY_SLUGS = ['lexiq-daily-5', 'lexiq-daily-7'];

@Component({
  selector: 'wg-ranking-page',
  imports: [Button, Notice, RouterLink, Skeleton],
  templateUrl: './ranking-page.html',
  styleUrl: './ranking-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RankingPage {
  protected readonly auth = inject(Auth);
  private readonly api = inject(GameApi);

  protected readonly periods: { value: LeaderboardPeriod; label: string; about: string }[] = [
    {
      value: 'day',
      label: $localize`:@@ranking.day:Today`,
      about: $localize`:@@rank.aboutDay:Today's word, by guesses then by time`,
    },
    {
      value: 'week',
      label: $localize`:@@ranking.week:Last 7 days`,
      about: $localize`:@@rank.aboutWeek:Words of the day found over the last 7 days`,
    },
    {
      value: 'streak',
      label: $localize`:@@ranking.streak:Streaks`,
      about: $localize`:@@rank.aboutStreak:Days in a row with the word found, still running`,
    },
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

  protected readonly about = computed(
    () => this.periods.find((option) => option.value === this.period())!.about,
  );

  /** The first three, second on the left and third on the right of the winner, as on a real podium. */
  protected readonly podium = computed(() => {
    const top = this.leaderboard()?.top.slice(0, 3) ?? [];
    return [top[1], top[0], top[2]].filter((entry) => entry !== undefined);
  });
  protected readonly rest = computed(() => this.leaderboard()?.top.slice(3) ?? []);
  /** The player's line, apart, when they are ranked below the top. */
  protected readonly meApart = computed(() => {
    const board = this.leaderboard();
    return board?.me && !board.top.some((entry) => entry.isMe) ? board.me : null;
  });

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

  /** What the rank is made of: guesses for the day, words for the week, days for the streaks. */
  protected scoreOf(entry: LeaderboardEntryDto): string {
    const n = entry.score;
    switch (this.leaderboard()?.period) {
      case 'week':
        return n === 1
          ? $localize`:@@rank.wordOne:1 word`
          : $localize`:@@rank.words:${n}:count: words`;
      case 'streak':
        return n === 1 ? $localize`:@@rank.dayOne:1 day` : $localize`:@@rank.days:${n}:count: days`;
      default:
        return n === 1
          ? $localize`:@@rank.guessOne:1 guess`
          : $localize`:@@rank.guesses:${n}:count: guesses`;
    }
  }

  /** Time spent, shown for the day and the week only. */
  protected timeOf(entry: LeaderboardEntryDto): string {
    if (this.leaderboard()?.period === 'streak') return '';
    const seconds = entry.durationSeconds;
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const rest = String(seconds % 60).padStart(2, '0');
    return hours ? `${hours}:${String(minutes).padStart(2, '0')}:${rest}` : `${minutes}:${rest}`;
  }

  protected playersText(players: number): string {
    return players === 1
      ? $localize`:@@rank.playersOne:1 player ranked`
      : $localize`:@@rank.players:${players}:count: players ranked`;
  }
}
