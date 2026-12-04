import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { SKINS } from '@wgames/shared';
import type { GameStatsDto, Language, LeaderboardDto, LexiqSessionDto } from '@wgames/shared';
import { APP_LANGUAGE } from '../core/language';
import { Board } from '../ui/board/board';
import { Button } from '../ui/button/button';
import { Keyboard, KeyboardKey, KeyboardLayout, keyStatesFrom } from '../ui/keyboard/keyboard';
import { Notice } from '../ui/notice/notice';
import { tileStateLabel } from '../ui/tile/tile';
import { ApiError } from '../core/api';
import { Auth } from '../core/auth';
import { RouterLink } from '@angular/router';
import { GameApi } from './game-api';
import { DailyRanking } from './daily-ranking';
import { GameStats } from './game-stats';
import { HowToPlay } from './how-to-play';
import { NextWordCountdown } from './next-word-countdown';
import { newBadge } from './streak-badges';
import { SKIN_NAMES } from './skins';
import { Sound } from './sound';
import { Today } from './today';
import { Circled } from '../ui/circled/circled';
import { Tile } from '../ui/tile/tile';
import { AdSlot } from '../ads/ad-slot';
import {
  buildRows,
  keepsOwnEnter,
  keyFromEvent,
  messageFor,
  shareText,
  shareUrl,
} from './game-view';

const LAYOUTS: Record<Language, KeyboardLayout> = { fr: 'azerty', en: 'qwerty' };

@Component({
  selector: 'wg-game-page',
  imports: [
    AdSlot,
    Board,
    Button,
    Circled,
    DailyRanking,
    GameStats,
    HowToPlay,
    Keyboard,
    NextWordCountdown,
    Notice,
    RouterLink,
    Tile,
  ],
  templateUrl: './game-page.html',
  styleUrl: './game-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown)': 'onKeydown($event)',
    '[attr.data-finished]': "session() && !playing() ? '' : null",
  },
})
export class GamePage {
  private readonly api = inject(GameApi);
  protected readonly auth = inject(Auth);
  protected readonly language = inject(APP_LANGUAGE);
  protected readonly keyboardLayout = LAYOUTS[this.language];
  protected readonly sound = inject(Sound);
  protected readonly today = inject(Today);
  /** On phones the result is a sheet over the board, which the player can lower to look at the grid. */
  protected readonly sheetOpen = signal(true);

  /** From the route, e.g. lexiq-daily-5. */
  readonly slug = input.required<string>();
  /** From the query string: the past day of an archive game. */
  readonly date = input<string>();

  protected readonly session = signal<LexiqSessionDto | null>(null);
  protected readonly typed = signal('');
  protected readonly busy = signal(false);
  protected readonly loadError = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);
  protected readonly shakeRow = signal<number | null>(null);
  protected readonly announcement = signal('');

  protected readonly rows = computed(() => {
    const session = this.session();
    return session ? buildRows(session, this.typed()) : [];
  });
  protected readonly keyStates = computed(() => keyStatesFrom(this.session()?.guesses ?? []));
  protected readonly playing = computed(() => this.session()?.status === 'playing');
  protected readonly finished = computed(() => this.session() !== null && !this.playing());
  protected readonly winRow = computed(() => {
    const session = this.session();
    return session?.status === 'won' ? session.guesses.length - 1 : null;
  });
  /** One mark per allowed guess: used, the one being typed, the ones left. */
  protected readonly pips = computed(() => {
    const session = this.session();
    if (!session) return [];
    return Array.from({ length: session.maxAttempts }, (_, i) =>
      i < session.attempts ? 'used' : i === session.attempts && this.playing() ? 'current' : 'left',
    );
  });
  protected readonly currentGuess = computed(() =>
    Math.min((this.session()?.attempts ?? 0) + 1, this.session()?.maxAttempts ?? 1),
  );
  /** The other daily game left to play today, offered once this one is over. */
  protected readonly next = computed(() => {
    const game = this.today
      .games()
      ?.find(
        (item) => item.slug !== this.slug() && (item.status === null || item.status === 'playing'),
      );
    return game
      ? { slug: game.slug, name: game.wordLength === 5 ? 'Lexiq' : `Lexiq ${game.wordLength}` }
      : null;
  });
  protected readonly checklist = computed(() =>
    (this.today.games() ?? []).map((game) => ({
      slug: game.slug,
      name: game.wordLength === 5 ? 'Lexiq' : `Lexiq ${game.wordLength}`,
      status: game.slug === this.slug() && this.playing() ? 'playing' : game.status,
    })),
  );
  protected readonly streak = computed(() => this.today.streak()?.currentStreak ?? 0);
  protected readonly title = computed(() => {
    const session = this.session();
    if (!session) return '';
    if (session.mode === 'daily') {
      return $localize`:@@game.titleDaily:Word of the day #${session.puzzleNumber}:number:`;
    }
    if (session.mode === 'archive') {
      return $localize`:@@game.titleArchive:Archive, word #${session.puzzleNumber}:number:`;
    }
    return session.mode === 'hardcore'
      ? $localize`:@@game.titleHardcore:Hard mode`
      : $localize`:@@game.titleFree:Free play`;
  });

  protected readonly stats = signal<GameStatsDto | null>(null);
  protected readonly leaderboard = signal<LeaderboardDto | null>(null);
  protected readonly shared = signal<string | null>(null);
  /** A badge this daily win just earned, announced once the stats are in. */
  protected readonly badge = computed(() => {
    const session = this.session();
    const stats = this.stats();
    if (!stats || session?.mode !== 'daily' || session.status !== 'won') return null;
    return newBadge(stats.currentStreak);
  });
  /** The skin that badge unlocks, if any. */
  protected readonly newSkin = computed(() => {
    const skin = SKINS.find((entry) => entry.streak > 0 && entry.streak === this.badge());
    return skin ? SKIN_NAMES[skin.id] : null;
  });

  constructor() {
    effect(() => {
      const slug = this.slug();
      this.date();
      untracked(() => this.load(slug));
    });

    // Fetched once the game is over, so the win just played is counted.
    effect(() => {
      const session = this.session();
      const finished = session !== null && !this.playing();
      this.stats.set(null);
      this.leaderboard.set(null);
      // An archive replay counts for nothing: no stats or ranking under it.
      if (!finished || session?.mode === 'archive') return;
      untracked(() => {
        this.sheetOpen.set(true);
        this.today.refresh();
        this.api
          .stats(this.slug(), this.language)
          .then((stats) => this.stats.set(stats))
          .catch(() => undefined);
        if (session.mode === 'daily') {
          this.api
            .leaderboard(this.slug(), this.language)
            .then((leaderboard) => this.leaderboard.set(leaderboard))
            .catch(() => undefined);
        }
      });
    });
  }

  protected async load(slug = this.slug()): Promise<void> {
    this.loadError.set(null);
    this.notice.set(null);
    this.shared.set(null);
    this.typed.set('');
    try {
      this.session.set(await this.api.start(slug, this.language, this.date()));
    } catch (error) {
      this.session.set(null);
      this.loadError.set(messageFor(error));
    }
  }

  protected press(key: KeyboardKey): void {
    const session = this.session();
    if (!session || !this.playing() || this.busy()) return;

    this.notice.set(null);
    if (key === 'enter') {
      void this.submit(session);
    } else if (key === 'backspace') {
      this.typed.update((typed) => typed.slice(0, -1));
    } else if (this.typed().length < session.wordLength) {
      this.typed.update((typed) => typed + key);
      this.sound.key();
    }
  }

  protected onKeydown(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    // Typing in the settings dialog must not reach the board.
    if (event.target instanceof Element && event.target.closest('dialog')) return;
    // Let a focused button or link (Try again, the header, the skip link...) handle its own Enter.
    if (event.key === 'Enter' && keepsOwnEnter(event.target, this.typed().length > 0)) return;

    const key = keyFromEvent(event);
    if (!key) return;
    event.preventDefault();
    this.press(key);
  }

  /** Share sheet on phones, clipboard elsewhere: a desktop share dialog is rarely what people want. */
  protected async share(session: LexiqSessionDto): Promise<void> {
    const text = shareText(session, shareUrl(session, this.slug(), this.auth.user()?.skin));
    this.shared.set(null);
    try {
      if (navigator.share && matchMedia('(pointer: coarse)').matches) {
        await navigator.share({ text });
        return;
      }
      await navigator.clipboard.writeText(text);
      this.shared.set($localize`:@@share.copied:Result copied`);
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return;
      this.shared.set($localize`:@@share.failed:Could not copy the result`);
    }
  }

  private async submit(session: LexiqSessionDto): Promise<void> {
    const guess = this.typed();
    if (guess.length < session.wordLength) {
      this.refuse($localize`:@@error.notEnoughLetters:Not enough letters`, session);
      return;
    }

    this.busy.set(true);
    try {
      const next = await this.api.guess(session.id, guess);
      this.typed.set('');
      this.session.set(next);
      this.announce(next);
      const stagger =
        parseFloat(
          getComputedStyle(document.documentElement).getPropertyValue('--reveal-stagger'),
        ) || 250;
      this.sound.reveal(next.guesses.at(-1)?.result ?? [], stagger);
      if (next.status === 'won') this.sound.win(stagger * next.wordLength + 300);
    } catch (error) {
      if (error instanceof ApiError && error.code === 'SESSION_CHANGED') {
        this.typed.set('');
        this.session.set(await this.api.get(session.id).catch(() => session));
      }
      this.refuse(messageFor(error), session);
    } finally {
      this.busy.set(false);
    }
  }

  private refuse(message: string, session: LexiqSessionDto): void {
    this.notice.set(message);
    this.sound.refuse();
    // Cleared first so the same row can shake twice in a row.
    this.shakeRow.set(null);
    requestAnimationFrame(() => this.shakeRow.set(session.attempts));
  }

  private announce(session: LexiqSessionDto): void {
    const last = session.guesses.at(-1);
    const row = last
      ? [...last.guess]
          .map((letter, i) => `${letter} ${tileStateLabel(last.result[i]!)}`)
          .join(', ')
      : '';
    const end =
      session.status === 'won'
        ? ' ' + $localize`:@@game.announceWon:You found it!`
        : session.status === 'lost'
          ? ' ' + $localize`:@@game.announceLost:The word was ${session.answer}:answer:.`
          : '';
    this.announcement.set(row + '.' + end);
  }
}
