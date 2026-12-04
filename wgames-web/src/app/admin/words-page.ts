import { HttpClient } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { UserRoleEnum } from '@wgames/shared';
import type { Language, ReturnDto, ScheduledWordDto } from '@wgames/shared';
import type { Observable } from 'rxjs';
import { apiUrl, send } from '../core/api';
import { Auth } from '../core/auth';
import { APP_LANGUAGE, LANGUAGE_NAMES } from '../core/language';
import { messageFor } from '../game/game-view';
import { Button } from '../ui/button/button';
import { Notice } from '../ui/notice/notice';
import { Skeleton } from '../ui/skeleton/skeleton';

/** The words of the day to come, for administrators: give a day another word or ban a word. */
@Component({
  selector: 'wg-words-page',
  imports: [Button, Notice, Skeleton],
  templateUrl: './words-page.html',
  styleUrl: './words-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WordsPage {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(Auth);
  private readonly locale = inject(APP_LANGUAGE);

  protected readonly isAdmin = computed(() => this.auth.user()?.role === UserRoleEnum.ADMIN);
  protected readonly languages = Object.keys(LANGUAGE_NAMES) as Language[];
  protected readonly languageNames = LANGUAGE_NAMES;
  protected readonly language = signal<Language>(this.locale);
  protected readonly words = signal<ScheduledWordDto[] | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly busy = signal(false);

  /** One table per word length. */
  protected readonly series = computed(() => {
    const words = this.words() ?? [];
    return [...new Set(words.map((word) => word.length))].map((length) => ({
      length,
      days: words.filter((word) => word.length === length),
    }));
  });
  /** In Paris, where the day of the word rolls over. */
  private readonly today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(
    new Date(),
  );

  constructor() {
    effect(() => {
      const language = this.language();
      if (!this.isAdmin()) return;
      untracked(() => {
        this.words.set(null);
        void this.apply(
          language,
          this.http.get<Schedule>(apiUrl(`/admin/words?language=${language}`)),
        );
      });
    });
  }

  protected chooseLanguage(event: Event): void {
    this.language.set((event.target as HTMLSelectElement).value as Language);
  }

  protected isToday(word: ScheduledWordDto): boolean {
    return word.dateKey <= this.today;
  }

  protected dayOf(word: ScheduledWordDto): string {
    return new Intl.DateTimeFormat(this.locale, {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      timeZone: 'UTC',
    }).format(new Date(`${word.dateKey}T12:00:00Z`));
  }

  protected replace({ length, dateKey }: ScheduledWordDto): void {
    const language = this.language();
    void this.apply(
      language,
      this.http.post<Schedule>(apiUrl('/admin/words/replace'), { language, length, dateKey }),
    );
  }

  protected ban({ word }: ScheduledWordDto): void {
    const question = $localize`:@@adminWords.confirmBan:Never pick ${word}:word: as a word to find again? This cannot be undone here.`;
    if (!confirm(question)) return;
    const language = this.language();
    void this.apply(
      language,
      this.http.post<Schedule>(apiUrl('/admin/words/ban'), { language, word }),
    );
  }

  private async apply(language: Language, request: Observable<Schedule>): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    try {
      const words = await send(request);
      // A slower answer about the other language must not replace the current list.
      if (language === this.language()) this.words.set(words);
    } catch (error) {
      this.error.set(messageFor(error));
    } finally {
      this.busy.set(false);
    }
  }
}

type Schedule = ReturnDto<ScheduledWordDto[]>;
