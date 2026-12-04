import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { ArchiveEntryDto, LeaderboardDto, LetterResult, TodayGameDto } from '@wgames/shared';
import { Auth } from '../core/auth';
import { APP_LANGUAGE } from '../core/language';
import { DailyRanking } from '../game/daily-ranking';
import { GameApi } from '../game/game-api';
import { modeName } from '../game/modes';
import { NextWordCountdown } from '../game/next-word-countdown';
import { STREAK_BADGES } from '../game/streak-badges';
import { Today } from '../game/today';
import { formatDuration, STARTED_KEY } from '../tandem/tandem-view';
import { readWelcomed, Welcome } from './welcome';
import { AdSlot } from '../ads/ad-slot';
import { Button } from '../ui/button/button';
import { Circled } from '../ui/circled/circled';

const DAY_MS = 86_400_000;
/** Same rule as the API: a freeze every 7 won days in a row, 2 saved at most. */
const FREEZE_EVERY = 7;
const MAX_FREEZES = 2;

function addDays(dateKey: string, days: number): string {
  return new Date(Date.parse(`${dateKey}T12:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

/** Before the API answers: both daily games, not started. */
const PLACEHOLDER: TodayGameDto[] = [
  {
    slug: 'lexiq-daily-5',
    wordLength: 5,
    maxAttempts: 6,
    puzzleNumber: null,
    status: null,
    score: null,
    attempts: 0,
    marks: null,
  },
  {
    slug: 'lexiq-daily-7',
    wordLength: 7,
    maxAttempts: 9,
    puzzleNumber: null,
    status: null,
    score: null,
    attempts: 0,
    marks: null,
  },
];

const PRACTICE = [
  {
    slug: 'lexiq-free-5',
    about: $localize`:@@home.free5About:As many words as you like.`,
    length: 5,
  },
  {
    slug: 'lexiq-hardcore-5',
    about: $localize`:@@home.hard5About:Found letters must be used again, and only your last guess stays on the board.`,
    length: 5,
  },
  { slug: 'lexiq-free-7', about: $localize`:@@home.free7About:Longer words, no limit.`, length: 7 },
];

type Card = TodayGameDto & {
  name: string;
  finished: boolean;
  marks: LetterResult[][];
  blanks: number[];
};

/** The day at a glance: what is left to play, the streak, and the rest of the games. */
@Component({
  selector: 'wg-home-page',
  imports: [AdSlot, Button, Circled, DailyRanking, NextWordCountdown, RouterLink, Welcome],
  templateUrl: './home-page.html',
  styleUrl: './home-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HomePage {
  protected readonly auth = inject(Auth);
  protected readonly today = inject(Today);
  private readonly api = inject(GameApi);
  private readonly language = inject(APP_LANGUAGE);

  protected readonly practice = PRACTICE.map((game) => ({
    ...game,
    name: modeName(game.slug),
    tiles: Array.from({ length: game.length }, (_, i) => i),
  }));
  protected readonly date = capitalize(
    new Intl.DateTimeFormat(this.language, {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    }).format(new Date()),
  );

  /** What is left to play comes first. */
  protected readonly cards = computed<Card[]>(() =>
    [...(this.today.games() ?? PLACEHOLDER)]
      .map((game) => ({
        ...game,
        name: game.wordLength === 5 ? 'Lexiq' : `Lexiq ${game.wordLength}`,
        finished: game.status !== null && game.status !== 'playing',
        marks: game.marks ?? [],
        blanks: Array.from({ length: game.wordLength }, (_, i) => i),
      }))
      .sort((a, b) => Number(a.finished) - Number(b.finished)),
  );
  protected readonly duration = formatDuration;
  /** A grid only opened is still to play: the marks stay in this browser. */
  protected readonly tandemStarted = computed(() => readStarted() === this.today.dateKey());
  protected readonly total = computed(
    () => this.cards().length + (this.today.alveo() ? 1 : 0) + (this.today.tandem() ? 1 : 0),
  );

  protected readonly streak = computed(() => this.today.streak()?.currentStreak ?? 0);
  protected readonly welcomed = signal(readWelcomed());
  /** Someone who never finished a word of the day, and did not close the welcome. */
  protected readonly showWelcome = computed(
    () => !this.welcomed() && this.today.streak()?.played === 0 && this.today.done() === 0,
  );
  protected readonly best = computed(() => this.today.streak()?.bestStreak ?? 0);
  protected readonly nextBadge = computed(
    () => STREAK_BADGES.find((days) => days > this.streak()) ?? null,
  );

  /**
   * The last seven days. The streak runs back from today (or yesterday) through won days
   * and the days a freeze covered.
   */
  protected readonly week = computed(() => {
    const five = this.today.games()?.find((game) => game.slug === 'lexiq-daily-5');
    const frozen = new Set(this.today.streak()?.frozenDays ?? []);
    const todayKey = this.today.dateKey() ?? new Date().toISOString().slice(0, 10);
    const label = new Intl.DateTimeFormat(this.language, { weekday: 'narrow' });
    let wins = this.streak();
    return [0, 1, 2, 3, 4, 5, 6]
      .map((back) => {
        const dateKey = addDays(todayKey, -back);
        const isFrozen = frozen.has(dateKey);
        const won = !isFrozen && wins > 0 && (back > 0 || five?.status === 'won');
        if (won) wins--;
        return {
          label: label.format(new Date(Date.now() - back * DAY_MS)),
          won,
          frozen: isFrozen,
          today: back === 0,
        };
      })
      .reverse();
  });

  protected readonly freezes = computed(() => this.today.streak()?.freezes ?? 0);
  /** Won days left before the next freeze, none when the reserve is full. */
  protected readonly nextFreeze = computed(() =>
    this.freezes() < MAX_FREEZES ? FREEZE_EVERY - (this.streak() % FREEZE_EVERY) : null,
  );
  /** Yesterday's word, while it is unplayed and can still be caught up in the daily game. */
  protected readonly catchUp = computed(() => {
    const todayKey = this.today.dateKey();
    if (!todayKey || !this.today.streak()?.played) return null;
    return this.missed().find((entry) => entry.dateKey === addDays(todayKey, -1)) ?? null;
  });

  protected readonly missed = signal<ArchiveEntryDto[]>([]);
  protected readonly ranking = signal<LeaderboardDto | null>(null);

  constructor() {
    this.today.refresh();
    const weekAgo = new Date(Date.now() - 7 * DAY_MS).toISOString().slice(0, 10);
    this.api
      .archive('lexiq-archive-5', this.language)
      .then((entries) =>
        this.missed.set(
          entries.filter((entry) => entry.status === null && entry.dateKey >= weekAgo),
        ),
      )
      .catch(() => undefined);
    this.api
      .leaderboard('lexiq-daily-5', this.language)
      .then((board) => this.ranking.set({ ...board, top: board.top.slice(0, 3) }))
      .catch(() => undefined);
  }

  protected dayOf(entry: ArchiveEntryDto): string {
    return new Intl.DateTimeFormat(this.language, { weekday: 'short', timeZone: 'UTC' }).format(
      new Date(`${entry.dateKey}T12:00:00Z`),
    );
  }
}

function readStarted(): string | null {
  try {
    return localStorage.getItem(STARTED_KEY);
  } catch {
    return null;
  }
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}
