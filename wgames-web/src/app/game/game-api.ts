import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import type {
  TodayDto,
  ArchiveEntryDto,
  CalendarDayDto,
  GameHistoryEntryDto,
  GameStatsDto,
  Language,
  LeaderboardDto,
  LeaderboardPeriod,
  ReturnDto,
  LexiqSessionDto,
} from '@wgames/shared';
import { apiUrl, send } from '../core/api';

@Injectable({ providedIn: 'root' })
export class GameApi {
  private readonly http = inject(HttpClient);

  /** Starts a game in a language, or resumes today's or the unfinished one. */
  /** `date`: the past day of an archive game. */
  start<T = LexiqSessionDto>(slug: string, language: Language = 'fr', date?: string): Promise<T> {
    return send(
      this.http.post<ReturnDto<T>>(
        apiUrl(`/games/${slug}/sessions`),
        { language, date },
        { withCredentials: true },
      ),
    );
  }

  get<T = LexiqSessionDto>(sessionId: string): Promise<T> {
    return send(
      this.http.get<ReturnDto<T>>(apiUrl(`/sessions/${sessionId}`), {
        withCredentials: true,
      }),
    );
  }

  /** `seconds`: the time spent, for the games that count it in the browser. */
  guess<T = LexiqSessionDto>(sessionId: string, guess: string, seconds?: number): Promise<T> {
    return send(
      this.http.post<ReturnDto<T>>(
        apiUrl(`/sessions/${sessionId}/guesses`),
        { guess, seconds },
        { withCredentials: true },
      ),
    );
  }

  stats(slug: string, language: Language): Promise<GameStatsDto> {
    return send(
      this.http.get<ReturnDto<GameStatsDto>>(apiUrl(`/games/${slug}/stats`), {
        params: { language },
        withCredentials: true,
      }),
    );
  }

  leaderboard(
    slug: string,
    language: Language,
    period: LeaderboardPeriod = 'day',
  ): Promise<LeaderboardDto> {
    return send(
      this.http.get<ReturnDto<LeaderboardDto>>(apiUrl(`/games/${slug}/leaderboard`), {
        params: { language, period },
        withCredentials: true,
      }),
    );
  }

  /** Where the player stands on today's daily games. Starts nothing. */
  today(language: Language): Promise<TodayDto> {
    return send(
      this.http.get<ReturnDto<TodayDto>>(apiUrl('/games/today'), {
        params: { language },
        withCredentials: true,
      }),
    );
  }

  /** Past words of the day of an archive game, newest first. */
  archive(slug: string, language: Language): Promise<ArchiveEntryDto[]> {
    return send(
      this.http.get<ReturnDto<ArchiveEntryDto[]>>(apiUrl(`/games/${slug}/archive`), {
        params: { language },
        withCredentials: true,
      }),
    );
  }

  /** The player's words of the day in a month (YYYY-MM). */
  calendar(language: Language, month: string): Promise<CalendarDayDto[]> {
    return send(
      this.http.get<ReturnDto<CalendarDayDto[]>>(apiUrl('/users/me/calendar'), {
        params: { language, month },
        withCredentials: true,
      }),
    );
  }

  /** The player's last finished games, newest first. */
  history(limit = 20): Promise<GameHistoryEntryDto[]> {
    return send(
      this.http.get<ReturnDto<GameHistoryEntryDto[]>>(apiUrl('/users/me/games'), {
        params: { limit },
        withCredentials: true,
      }),
    );
  }
}
