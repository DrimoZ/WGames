import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { ArchiveEntryDto } from '@wgames/shared';
import { APP_LANGUAGE } from '../core/language';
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

/** Calendar day in Paris, as YYYY-MM-DD: the words of the day change at midnight there. */
const parisKey = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date());

type Word = ArchiveEntryDto & { day: string; slug: string; yesterday: boolean };

/**
 * The past words of the day, in the site language: the ones left to play first, then the ones played,
 * which open as they were played. Yesterday's word is played in the daily game, where it still counts.
 */
@Component({
  selector: 'wg-archive-page',
  imports: [Button, Notice, RouterLink],
  templateUrl: './archive-page.html',
  styleUrl: './archive-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ArchivePage {
  private readonly api = inject(GameApi);
  private readonly language = inject(APP_LANGUAGE);

  protected readonly slugs = ARCHIVE_SLUGS;
  protected readonly slug = signal(ARCHIVE_SLUGS[0]!);
  protected readonly entries = signal<ArchiveEntryDto[] | null>(null);
  protected readonly error = signal<string | null>(null);

  private readonly yesterdayKey = new Date(Date.parse(`${parisKey()}T12:00:00Z`) - 86_400_000)
    .toISOString()
    .slice(0, 10);
  private readonly dayFormat = new Intl.DateTimeFormat(this.language, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });

  private readonly words = computed<Word[]>(() =>
    (this.entries() ?? []).map((entry) => {
      const yesterday = entry.dateKey === this.yesterdayKey;
      return {
        ...entry,
        day: this.dayFormat.format(new Date(`${entry.dateKey}T12:00:00Z`)),
        yesterday,
        slug: yesterday && entry.status === null ? DAILY_OF[this.slug()]! : this.slug(),
      };
    }),
  );
  protected readonly toPlay = computed(() =>
    this.words().filter((word) => word.status === null || word.status === 'playing'),
  );
  protected readonly played = computed(() =>
    this.words().filter((word) => word.status !== null && word.status !== 'playing'),
  );

  constructor() {
    effect(() => {
      const slug = this.slug();
      untracked(() => {
        this.error.set(null);
        this.entries.set(null);
        this.api
          .archive(slug, this.language)
          .then((entries) => {
            if (slug === this.slug()) this.entries.set(entries);
          })
          .catch((error: unknown) => this.error.set(messageFor(error)));
      });
    });
  }

  /** On this page the game is only told apart by its length. */
  protected lengthOf(slug: string): string {
    return slug.endsWith('-7')
      ? $localize`:@@archive.seven:7 letters`
      : $localize`:@@archive.five:5 letters`;
  }

  protected resultOf(word: Word): string {
    if (word.status !== 'won') return $localize`:@@calendar.legendLost:Not found`;
    return word.score === 1
      ? $localize`:@@archive.foundInOne:Found in 1 guess`
      : $localize`:@@archive.foundIn:Found in ${word.score}:count: guesses`;
  }
}
