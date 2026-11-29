import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import type {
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
  start(slug: string, language: Language = 'fr'): Promise<LexiqSessionDto> {
    return send(
      this.http.post<ReturnDto<LexiqSessionDto>>(
        apiUrl(`/games/${slug}/sessions`),
        { language },
        { withCredentials: true },
      ),
    );
  }

  get(sessionId: string): Promise<LexiqSessionDto> {
    return send(
      this.http.get<ReturnDto<LexiqSessionDto>>(apiUrl(`/sessions/${sessionId}`), {
        withCredentials: true,
      }),
    );
  }

  guess(sessionId: string, guess: string): Promise<LexiqSessionDto> {
    return send(
      this.http.post<ReturnDto<LexiqSessionDto>>(
        apiUrl(`/sessions/${sessionId}/guesses`),
        { guess },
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

  leaderboard(slug: string, language: Language, period: LeaderboardPeriod = 'day'): Promise<LeaderboardDto> {
    return send(
      this.http.get<ReturnDto<LeaderboardDto>>(apiUrl(`/games/${slug}/leaderboard`), {
        params: { language, period },
        withCredentials: true,
      }),
    );
  }

  /** The signed in player's last finished games, newest first. */
  history(limit = 20): Promise<GameHistoryEntryDto[]> {
    return send(
      this.http.get<ReturnDto<GameHistoryEntryDto[]>>(apiUrl('/users/me/games'), {
        params: { limit },
      }),
    );
  }
}
