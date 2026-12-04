import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import type { AlveoSessionDto, GameStatsDto } from '@wgames/shared';
import { ApiError } from '../core/api';
import { APP_LANGUAGE } from '../core/language';
import { GameApi } from '../game/game-api';
import { GameStats } from '../game/game-stats';
import { NextGame } from '../game/next-game';
import { keepsOwnEnter, keyFromEvent, messageFor } from '../game/game-view';
import { Sound } from '../game/sound';
import { Today } from '../game/today';
import { Button } from '../ui/button/button';
import { Notice } from '../ui/notice/notice';
import { alveoShareText, isPangram, levelName, levelOf } from './alveo-view';

const SLUG = 'alveo-daily';
const SEEN_KEY = 'wgames.alveoRulesSeen';
const MAX_LENGTH = 20;

/** The grid of seven letters of the day: type or tap words, each one with the center letter. */
@Component({
  selector: 'wg-alveo-page',
  imports: [Button, GameStats, NextGame, Notice, RouterLink],
  templateUrl: './alveo-page.html',
  styleUrl: './alveo-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:keydown)': 'onKeydown($event)' },
})
export class AlveoPage {
  private readonly api = inject(GameApi);
  private readonly today = inject(Today);
  private readonly sound = inject(Sound);
  private readonly language = inject(APP_LANGUAGE);
  private readonly rules = viewChild.required<ElementRef<HTMLDialogElement>>('rules');

  /** From the query string: yesterday, to see its words. */
  readonly date = input<string>();

  protected readonly session = signal<AlveoSessionDto | null>(null);
  protected readonly typed = signal('');
  protected readonly busy = signal(false);
  protected readonly loadError = signal<string | null>(null);
  protected readonly notice = signal<{ text: string; error: boolean } | null>(null);
  protected readonly shared = signal<string | null>(null);
  /** The six letters around the center, in the order the player shuffled them. */
  private readonly outer = signal<string[]>([]);

  protected readonly center = computed(() => this.session()?.letters[0] ?? '');
  /** Rows of the honeycomb: two cells, three with the center in the middle, two. */
  protected readonly cells = computed(() => {
    const [a, b, c, d, e, f] = this.outer();
    return [
      [a!, b!],
      [c!, this.center(), d!],
      [e!, f!],
    ];
  });
  protected readonly level = computed(() => {
    const session = this.session();
    return session ? levelName(levelOf(session)) : '';
  });
  protected readonly reached = computed(() => this.session()?.status === 'won');
  /** The bar fills up to the goal, then up to what all the common words are worth. */
  protected readonly progress = computed(() => {
    const session = this.session();
    if (!session) return 0;
    const max = this.reached() ? session.commonPoints : session.goal;
    return Math.min(100, (session.points / max) * 100);
  });
  protected readonly found = computed(() =>
    [...(this.session()?.words ?? [])]
      .sort((a, b) => a.word.localeCompare(b.word))
      .map((entry) => ({ ...entry, pangram: isPangram(entry.word) })),
  );

  /** The words of a closed grid, found or not. */
  protected readonly answers = computed(() => {
    const session = this.session();
    const found = new Set(session?.words.map(({ word }) => word));
    return (session?.answers ?? []).map((word) => ({ word, found: found.has(word) }));
  });
  protected readonly yesterday = computed(() => {
    const today = this.session()?.dateKey;
    return today ? new Date(Date.parse(today) - 86_400_000).toISOString().slice(0, 10) : '';
  });

  /** The streak and totals, once the goal of this grid is reached. */
  protected readonly stats = signal<GameStatsDto | null>(null);

  constructor() {
    effect(() => {
      if (!this.reached()) return;
      untracked(() => {
        this.api
          .stats(SLUG, this.language)
          .then((stats) => this.stats.set(stats))
          .catch(() => undefined);
      });
    });
    // Going from today's grid to yesterday's keeps this component: reload on the date.
    effect(() => {
      this.date();
      untracked(() => void this.load());
    });
    afterNextRender(() => {
      if (!readSeen()) this.openRules();
    });
  }

  protected async load(): Promise<void> {
    this.loadError.set(null);
    this.session.set(null);
    this.stats.set(null);
    this.notice.set(null);
    this.shared.set(null);
    this.typed.set('');
    try {
      const session = await this.api.start<AlveoSessionDto>(SLUG, this.language, this.date());
      this.session.set(session);
      this.outer.set([...session.letters.slice(1)]);
    } catch (error) {
      this.loadError.set(messageFor(error));
    }
  }

  protected type(letter: string): void {
    const session = this.session();
    if (!session || session.answers || this.busy() || this.typed().length >= MAX_LENGTH) return;
    this.notice.set(null);
    this.typed.update((typed) => typed + letter);
    this.sound.key();
  }

  protected erase(): void {
    this.notice.set(null);
    this.typed.update((typed) => typed.slice(0, -1));
  }

  protected shuffle(): void {
    this.outer.update((letters) =>
      letters
        .map((letter) => ({ letter, order: Math.random() }))
        .sort((a, b) => a.order - b.order)
        .map(({ letter }) => letter),
    );
  }

  protected async submit(): Promise<void> {
    const session = this.session();
    const word = this.typed();
    if (!session || !word || this.busy()) return;

    this.busy.set(true);
    this.shared.set(null);
    try {
      const next = await this.api.guess<AlveoSessionDto>(session.id, word);
      const points = next.points - session.points;
      this.session.set(next);
      const justReached = next.status === 'won' && session.status !== 'won';
      this.notice.set({
        error: false,
        text: justReached
          ? $localize`:@@alveo.reached:${word}:word: +${points}:points:. Goal reached, the day counts!`
          : $localize`:@@alveo.scored:${word}:word: +${points}:points:`,
      });
      if (justReached) {
        this.sound.win(0);
        this.today.refresh();
      }
    } catch (error) {
      if (error instanceof ApiError && error.code === 'SESSION_CHANGED') {
        this.session.set(await this.api.get<AlveoSessionDto>(session.id).catch(() => session));
      }
      this.notice.set({ error: true, text: messageFor(error) });
      this.sound.refuse();
    } finally {
      this.typed.set('');
      this.busy.set(false);
    }
  }

  protected onKeydown(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.target instanceof Element && event.target.closest('dialog')) return;
    // A focused button or link keeps its own Enter.
    if (event.key === 'Enter' && keepsOwnEnter(event.target, this.typed().length > 0)) return;

    const key = keyFromEvent(event);
    if (!key) return;
    event.preventDefault();
    if (key === 'enter') void this.submit();
    else if (key === 'backspace') this.erase();
    else this.type(key);
  }

  protected async shareResult(session: AlveoSessionDto): Promise<void> {
    const text = alveoShareText(
      session,
      `${location.origin}/play/${SLUG}?lang=${session.language}`,
    );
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

  protected openRules(): void {
    this.rules().nativeElement.showModal();
  }

  protected rulesClosed(): void {
    try {
      localStorage.setItem(SEEN_KEY, 'true');
    } catch {
      // Private mode: the rules show again next time.
    }
  }
}

function readSeen(): boolean {
  try {
    return localStorage.getItem(SEEN_KEY) === 'true';
  } catch {
    return false;
  }
}
