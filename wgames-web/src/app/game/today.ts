import { Injectable, computed, inject, signal } from '@angular/core';
import type { GameStatsDto, TodayAlveoDto, TodayGameDto, TodayTandemDto } from '@wgames/shared';
import { APP_LANGUAGE } from '../core/language';
import { GameApi } from './game-api';
import { messageFor } from './game-view';

export type Challenge = { slug: string; name: string; status: 'todo' | 'playing' | 'done' };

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
  /** Why today could not be read, for the home page to say it instead of showing an empty day. */
  readonly error = signal<string | null>(null);
  /** Stats of the 5-letter word of the day, the streak everyone talks about. */
  readonly streak = signal<GameStatsDto | null>(null);
  /** Every daily challenge with where the player stands, in the order of the home page. */
  readonly challenges = computed<Challenge[]>(() => {
    const alveo = this.alveo();
    const tandem = this.tandem();
    const challenges: Challenge[] = (this.games() ?? []).map((game) => ({
      slug: game.slug,
      name: game.wordLength === 5 ? 'Lexiq' : `Lexiq ${game.wordLength}`,
      status: game.status === null ? 'todo' : game.status === 'playing' ? 'playing' : 'done',
    }));
    // The day of Alveo and Tandem counts once the goal is reached, or the grid solved.
    if (alveo) {
      const status = alveo.status === 'won' ? 'done' : alveo.words ? 'playing' : 'todo';
      challenges.push({ slug: 'alveo-daily', name: 'Alveo', status });
    }
    if (tandem) {
      const status = tandem.status === 'won' ? 'done' : 'todo';
      challenges.push({ slug: 'tandem-daily', name: 'Tandem', status });
    }
    return challenges;
  });
  readonly done = computed(() => this.challenges().filter((game) => game.status === 'done').length);

  /** Read again after a game ends, or when the player signs in or out. */
  refresh(): void {
    this.api
      .today(this.language)
      .then((today) => {
        this.games.set(today.games);
        this.alveo.set(today.alveo);
        this.tandem.set(today.tandem);
        this.dateKey.set(today.dateKey);
        this.error.set(null);
      })
      .catch((error) => this.error.set(messageFor(error)));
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
