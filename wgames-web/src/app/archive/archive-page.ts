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
import type { ArchiveEntryDto, Language } from '@wgames/shared';
import { APP_LANGUAGE, LANGUAGE_NAMES } from '../core/language';
import { GameApi } from '../game/game-api';
import { messageFor } from '../game/game-view';
import { Button } from '../ui/button/button';
import { Notice } from '../ui/notice/notice';

const ARCHIVE_SLUGS = ['lexiq-archive-5', 'lexiq-archive-7'];
/** The daily game whose past words each archive replays. */
const DAILY_OF: Record<string, string> = {
  'lexiq-archive-5': 'lexiq-daily-5',
  'lexiq-archive-7': 'lexiq-daily-7',
};

/** A day of the month: a past word to play, today's word, or a day without one. */
type ArchiveCell = {
  day: number;
  dateKey: string;
  state: 'won' | 'lost' | 'playing' | 'open' | 'today' | 'none';
  entry: ArchiveEntryDto | null;
  label: string;
} | null;

/** Calendar day in Paris, as YYYY-MM-DD: the words of the day change at midnight there. */
const parisKey = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date());

@Component({
  selector: 'wg-archive-page',
  imports: [Button, Notice, RouterLink],
  templateUrl: './archive-page.html',
  styleUrl: './archive-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ArchivePage {
  private readonly api = inject(GameApi);
  private readonly appLanguage = inject(APP_LANGUAGE);

  protected readonly slugs = ARCHIVE_SLUGS;
  protected readonly languages = Object.keys(LANGUAGE_NAMES) as Language[];
  protected readonly languageNames = LANGUAGE_NAMES;
  protected readonly weekdays = [...Array(7)].map((_, i) =>
    // 2024-01-01 was a Monday: the week starts on Monday, as in France.
    new Intl.DateTimeFormat(this.appLanguage, { weekday: 'narrow', timeZone: 'UTC' }).format(
      new Date(Date.UTC(2024, 0, 1 + i)),
    ),
  );

  protected readonly slug = signal(ARCHIVE_SLUGS[0]!);
  protected readonly language = signal<Language>(this.appLanguage);
  protected readonly entries = signal<ArchiveEntryDto[] | null>(null);
  protected readonly error = signal<string | null>(null);

  private readonly todayKey = parisKey();
  /** Unplayed, yesterday's word is caught up in the daily game, where it still counts for the streak. */
  protected readonly yesterdayKey = new Date(Date.parse(`${this.todayKey}T12:00:00Z`) - 86_400_000)
    .toISOString()
    .slice(0, 10);
  protected readonly month = signal(this.todayKey.slice(0, 7));
  protected readonly dailySlug = computed(() => DAILY_OF[this.slug()]!);

  private readonly longDay = new Intl.DateTimeFormat(this.appLanguage, {
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  });
  protected readonly monthLabel = computed(() =>
    new Intl.DateTimeFormat(this.appLanguage, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
      new Date(`${this.month()}-15T12:00:00Z`),
    ),
  );

  /** Months that have past words, from the first one to this month. */
  private readonly firstMonth = computed(() => {
    const entries = this.entries() ?? [];
    return entries.length ? entries[entries.length - 1]!.dateKey.slice(0, 7) : this.todayKey.slice(0, 7);
  });
  protected readonly canGoBack = computed(() => this.month() > this.firstMonth());
  protected readonly canGoForward = computed(() => this.month() < this.todayKey.slice(0, 7));

  protected readonly cells = computed<ArchiveCell[]>(() => {
    const [year, month] = this.month().split('-').map(Number) as [number, number];
    const offset = (new Date(Date.UTC(year, month - 1, 1)).getUTCDay() + 6) % 7;
    const length = new Date(Date.UTC(year, month, 0)).getUTCDate();
    const byDay = new Map((this.entries() ?? []).map((entry) => [entry.dateKey, entry]));

    const cells: ArchiveCell[] = Array(offset).fill(null);
    for (let day = 1; day <= length; day++) {
      const dateKey = `${this.month()}-${String(day).padStart(2, '0')}`;
      const entry = byDay.get(dateKey) ?? null;
      const state: NonNullable<ArchiveCell>['state'] =
        dateKey === this.todayKey
          ? 'today'
          : !entry
            ? 'none'
            : entry.status === 'won'
              ? 'won'
              : entry.status === 'lost' || entry.status === 'abandoned'
                ? 'lost'
                : entry.status === 'playing'
                  ? 'playing'
                  : 'open';
      const date = this.longDay.format(new Date(`${dateKey}T12:00:00Z`));
      const label = entry ? `${date}, #${entry.puzzleNumber}, ${STATE_LABELS[state]}` : `${date}, ${STATE_LABELS[state]}`;
      cells.push({ day, dateKey, state, entry, label });
    }
    return cells;
  });

  /** Words of this month not found yet: not started, or started and left. */
  private readonly open = computed(() =>
    this.cells().filter((cell) => cell?.state === 'open' || cell?.state === 'playing'),
  );
  protected readonly toCatchUp = computed(() => this.open().length);
  /** The oldest of them, offered first. */
  protected readonly oldestOpen = computed(() => this.open()[0]?.dateKey ?? null);

  constructor() {
    effect(() => {
      const slug = this.slug();
      const language = this.language();
      untracked(() => {
        this.error.set(null);
        this.entries.set(null);
        this.api
          .archive(slug, language)
          .then((entries) => {
            if (slug === this.slug() && language === this.language()) this.entries.set(entries);
          })
          .catch((error: unknown) => this.error.set(messageFor(error)));
      });
    });
  }

  protected shiftMonth(step: number): void {
    const [year, month] = this.month().split('-').map(Number) as [number, number];
    this.month.set(new Date(Date.UTC(year, month - 1 + step, 1)).toISOString().slice(0, 7));
  }

  /** On this page the game is only told apart by its length. */
  protected lengthOf(slug: string): string {
    return slug.endsWith('-7') ? $localize`:@@archive.seven:7 letters` : $localize`:@@archive.five:5 letters`;
  }

  protected chooseLanguage(event: Event): void {
    this.language.set((event.target as HTMLSelectElement).value as Language);
  }

  protected catchUpText(count: number): string {
    if (count === 0) return $localize`:@@archive.caughtUp:Nothing to catch up on this month`;
    return count === 1
      ? $localize`:@@archive.catchUpOne:1 word to catch up on this month`
      : $localize`:@@archive.catchUp:${count}:count: words to catch up on this month`;
  }
}

const STATE_LABELS: Record<NonNullable<ArchiveCell>['state'], string> = {
  won: $localize`:@@calendar.won:word found`,
  lost: $localize`:@@calendar.lost:word not found`,
  playing: $localize`:@@archive.cellPlaying:started`,
  open: $localize`:@@archive.cellOpen:to play`,
  today: $localize`:@@archive.cellToday:today's word`,
  none: $localize`:@@archive.cellNone:no word`,
};
