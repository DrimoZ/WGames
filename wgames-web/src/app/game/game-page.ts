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
import type { WordleSessionDto } from '@wgames/shared';
import { Board } from '../ui/board/board';
import { Button } from '../ui/button/button';
import { Keyboard, KeyboardKey, keyStatesFrom } from '../ui/keyboard/keyboard';
import { Notice } from '../ui/notice/notice';
import { GameApi, GameApiError } from './game-api';
import { buildRows, keyFromEvent, messageFor } from './game-view';

const RESULT_LABELS = { correct: 'correct', present: 'wrong spot', absent: 'not in the word' };

@Component({
  selector: 'wg-game-page',
  imports: [Board, Button, Keyboard, Notice],
  templateUrl: './game-page.html',
  styleUrl: './game-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:keydown)': 'onKeydown($event)' },
})
export class GamePage {
  private readonly api = inject(GameApi);

  /** From the route, e.g. wordle-daily-5. */
  readonly slug = input.required<string>();

  protected readonly session = signal<WordleSessionDto | null>(null);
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
  protected readonly title = computed(() => {
    const session = this.session();
    if (!session) return '';
    if (session.mode === 'daily') return `Word of the day #${session.puzzleNumber}`;
    return session.mode === 'hardcore' ? 'Hard mode' : 'Free play';
  });

  constructor() {
    effect(() => {
      const slug = this.slug();
      untracked(() => this.load(slug));
    });
  }

  protected async load(slug = this.slug()): Promise<void> {
    this.loadError.set(null);
    this.notice.set(null);
    this.typed.set('');
    try {
      this.session.set(await this.api.start(slug));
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
    }
  }

  protected onKeydown(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    // Let a focused button (Try again, Play again...) handle its own Enter.
    if (event.key === 'Enter' && event.target instanceof HTMLButtonElement) return;

    const key = keyFromEvent(event);
    if (!key) return;
    event.preventDefault();
    this.press(key);
  }

  private async submit(session: WordleSessionDto): Promise<void> {
    const guess = this.typed();
    if (guess.length < session.wordLength) {
      this.refuse('Not enough letters', session);
      return;
    }

    this.busy.set(true);
    try {
      const next = await this.api.guess(session.id, guess);
      this.typed.set('');
      this.session.set(next);
      this.announce(next);
    } catch (error) {
      if (error instanceof GameApiError && error.code === 'SESSION_CHANGED') {
        this.typed.set('');
        this.session.set(await this.api.get(session.id).catch(() => session));
      }
      this.refuse(messageFor(error), session);
    } finally {
      this.busy.set(false);
    }
  }

  private refuse(message: string, session: WordleSessionDto): void {
    this.notice.set(message);
    // Cleared first so the same row can shake twice in a row.
    this.shakeRow.set(null);
    requestAnimationFrame(() => this.shakeRow.set(session.attempts));
  }

  private announce(session: WordleSessionDto): void {
    const last = session.guesses.at(-1);
    const row = last
      ? [...last.guess].map((letter, i) => `${letter} ${RESULT_LABELS[last.result[i]!]}`).join(', ')
      : '';
    const end =
      session.status === 'won'
        ? ' You found it!'
        : session.status === 'lost'
          ? ` The word was ${session.answer}.`
          : '';
    this.announcement.set(row + '.' + end);
  }
}
