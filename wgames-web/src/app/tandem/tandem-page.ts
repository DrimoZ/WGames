import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  computed,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { TANDEM_SIZE, tandemMistakes } from '@wgames/shared';
import type { GameStatsDto, TandemSessionDto } from '@wgames/shared';
import { APP_LANGUAGE } from '../core/language';
import { GameApi } from '../game/game-api';
import { GameStats } from '../game/game-stats';
import { NextGame } from '../game/next-game';
import { messageFor } from '../game/game-view';
import { Sound } from '../game/sound';
import { Today } from '../game/today';
import { Button } from '../ui/button/button';
import { Notice } from '../ui/notice/notice';
import { formatDuration, nextMark, restoreGrid, STARTED_KEY, tandemShareText } from './tandem-view';

const SLUG = 'tandem-daily';
const SEEN_KEY = 'wgames.tandemRulesSeen';
const GRID_KEY = 'wgames.tandem.';

/** The grid of the day: two marks to place by deduction. It stays in the browser until solved. */
@Component({
  selector: 'wg-tandem-page',
  imports: [Button, GameStats, NextGame, Notice, RouterLink],
  templateUrl: './tandem-page.html',
  styleUrl: './tandem-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TandemPage {
  private readonly api = inject(GameApi);
  private readonly today = inject(Today);
  private readonly sound = inject(Sound);
  private readonly language = inject(APP_LANGUAGE);
  private readonly rules = viewChild.required<ElementRef<HTMLDialogElement>>('rules');

  /** From the query string: yesterday, to finish its grid. */
  readonly date = input<string>();

  protected readonly session = signal<TandemSessionDto | null>(null);
  protected readonly grid = signal('');
  protected readonly error = signal<string | null>(null);
  protected readonly shared = signal<string | null>(null);
  protected readonly stats = signal<GameStatsDto | null>(null);
  /** Seconds spent on the grid: rules read and time away do not count. */
  private readonly elapsed = signal(0);

  protected readonly solved = computed(() => this.session()?.status === 'won');
  private readonly mistakes = computed(() => tandemMistakes(this.grid()));
  protected readonly broken = computed(() => this.mistakes().size > 0);
  protected readonly cells = computed(() => {
    const givens = this.session()?.givens ?? '';
    return [...this.grid()].map((mark, i) => ({
      mark,
      given: givens[i] !== '.',
      wrong: this.mistakes().has(i),
      label: this.labelOf(mark, Math.floor(i / TANDEM_SIZE) + 1, (i % TANDEM_SIZE) + 1),
    }));
  });
  protected readonly time = computed(() => {
    const session = this.session();
    return session ? formatDuration(session.score ?? this.elapsed()) : '';
  });

  constructor() {
    const timer = setInterval(() => this.tick(), 1000);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
    afterNextRender(() => {
      if (!read(SEEN_KEY)) this.openRules();
      void this.load();
    });
  }

  protected async load(): Promise<void> {
    this.error.set(null);
    try {
      this.show(await this.api.start<TandemSessionDto>(SLUG, this.language, this.date()));
    } catch (error) {
      this.error.set(messageFor(error));
    }
  }

  protected tap(index: number): void {
    const session = this.session();
    if (!session || session.status !== 'playing' || session.givens[index] !== '.') return;
    const grid = this.grid();
    this.change(grid.slice(0, index) + nextMark(grid[index]!) + grid.slice(index + 1));
    this.sound.key();
  }

  protected clear(): void {
    const session = this.session();
    if (session?.status === 'playing') this.change(session.givens);
  }

  protected openRules(): void {
    this.rules().nativeElement.showModal();
  }

  protected rulesClosed(): void {
    write(SEEN_KEY, 'true');
  }

  protected async share(session: TandemSessionDto): Promise<void> {
    const text = tandemShareText(session, `${location.origin}/play/${SLUG}`);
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

  private tick(): void {
    const session = this.session();
    if (session?.status !== 'playing' || document.hidden || document.querySelector('dialog[open]'))
      return;
    this.elapsed.update((seconds) => seconds + 1);
    write(GRID_KEY + session.id + '.seconds', String(this.elapsed()));
  }

  private change(grid: string): void {
    this.grid.set(grid);
    this.error.set(null);
    const session = this.session()!;
    write(GRID_KEY + session.id, grid);
    write(STARTED_KEY, session.dateKey!);
    // Full and without a broken rule: that is the one answer.
    if (!grid.includes('.') && !this.broken()) void this.submit(session, grid);
  }

  private async submit(session: TandemSessionDto, grid: string): Promise<void> {
    try {
      this.show(
        await this.api.guess<TandemSessionDto>(session.id, grid, Math.max(1, this.elapsed())),
      );
      this.sound.win(0);
      this.today.refresh();
    } catch (error) {
      this.error.set(messageFor(error));
    }
  }

  private show(session: TandemSessionDto): void {
    this.session.set(session);
    this.elapsed.set(Number(read(GRID_KEY + session.id + '.seconds')) || 0);
    this.grid.set(session.solution ?? restoreGrid(read(GRID_KEY + session.id), session.givens));
    if (session.status !== 'won') return;
    this.api
      .stats(SLUG, this.language)
      .then((stats) => this.stats.set(stats))
      .catch(() => undefined);
  }

  private labelOf(mark: string, row: number, column: number): string {
    const name =
      mark === '0'
        ? $localize`:@@tandem.square:square`
        : mark === '1'
          ? $localize`:@@tandem.ring:ring`
          : $localize`:@@tandem.empty:empty`;
    return $localize`:@@tandem.cell:Row ${row}:row:, column ${column}:column:: ${name}:mark:`;
  }
}

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Private mode: the grid is lost on reload.
  }
}
