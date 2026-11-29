import {
  ChangeDetectionStrategy,
  Component,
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
import { modeName } from '../game/modes';
import { Notice } from '../ui/notice/notice';

const ARCHIVE_SLUGS = ['lexiq-archive-5', 'lexiq-archive-7'];

@Component({
  selector: 'wg-archive-page',
  imports: [Notice, RouterLink],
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
  protected readonly modeName = modeName;

  protected readonly slug = signal(ARCHIVE_SLUGS[0]!);
  protected readonly language = signal<Language>(this.appLanguage);
  protected readonly entries = signal<ArchiveEntryDto[] | null>(null);
  protected readonly error = signal<string | null>(null);

  private readonly day = new Intl.DateTimeFormat(this.appLanguage, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });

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

  /** The day is a calendar date: read at noon UTC so no timezone moves it. */
  protected dayOf(entry: ArchiveEntryDto): string {
    return this.day.format(new Date(`${entry.dateKey}T12:00:00Z`));
  }

  protected chooseLanguage(event: Event): void {
    this.language.set((event.target as HTMLSelectElement).value as Language);
  }
}
