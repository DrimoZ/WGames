import { Injectable, computed, inject, signal } from '@angular/core';
import type { GameStatsDto, TodayAlveoDto, TodayGameDto, TodayTandemDto } from '@wgames/shared';
import { APP_LANGUAGE } from '../core/language';
import { GameApi } from './game-api';

/** Today's daily games and the streak: read by the top bar, the home page and the game. */
@Injectable({ providedIn: 'root' })
export class Today {
  private readonly api = inject(GameApi);
  private readonly language = inject(APP_LANGUAGE);

  readonly games = signal<TodayGameDto[] | null>(null);
  readonly alveo = signal<TodayAlveoDto | null>(null);
  readonly tandem = signal<TodayTandemDto | null>(null);
  readonly tandemStreak = signal(0);
  /** Days in a row with the Alveo goal reached: its own streak. */
  readonly alveoStreak = signal(0);
  /** Today in Paris, as YYYY-MM-DD, from the API. */
  readonly dateKey = signal<string | null>(null);
  /** Stats of the 5-letter word of the day, the streak everyone talks about. */
  readonly streak = signal<GameStatsDto | null>(null);
  readonly done = computed(
    () =>
      (this.games()?.filter((game) => game.status && game.status !== 'playing').length ?? 0) +
      (this.alveo()?.status === 'won' ? 1 : 0) +
      (this.tandem()?.status === 'won' ? 1 : 0),
  );

  /** Read again after a game ends, or when the player signs in or out. */
  refresh(): void {
    this.api
      .today(this.language)
      .then((today) => {
        this.games.set(today.games);
        this.alveo.set(today.alveo);
        this.tandem.set(today.tandem);
        this.dateKey.set(today.dateKey);
      })
      .catch(() => undefined);
    this.api
      .stats('tandem-daily', this.language)
      .then((stats) => this.tandemStreak.set(stats.currentStreak))
      .catch(() => undefined);
    this.api
      .stats('alveo-daily', this.language)
      .then((stats) => this.alveoStreak.set(stats.currentStreak))
      .catch(() => undefined);
    this.api
      .stats('lexiq-daily-5', this.language)
      .then((stats) => this.streak.set(stats))
      .catch(() => undefined);
  }
}
