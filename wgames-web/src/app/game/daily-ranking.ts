import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { LeaderboardDto, LeaderboardEntryDto } from '@wgames/shared';

/**
 * A daily game's ranking: of the day under a finished game, or any period on the ranking page.
 * Guests are invited to create an account to appear.
 */
@Component({
  selector: 'wg-daily-ranking',
  imports: [RouterLink],
  template: `
    @if (heading()) {
      <h3 i18n="@@ranking.title">Today's Lexiq ranking</h3>
    }

    @if (rows().length) {
      <ol>
        @for (entry of rows(); track entry.rank + entry.displayName) {
          <li [class.me]="entry.isMe">
            <span class="rank">{{ entry.rank }}</span>
            <span class="name">
              {{ entry.displayName }}
              @if (entry.isMe) {
                <span i18n="@@ranking.you">(you)</span>
              }
            </span>
            @switch (leaderboard().period) {
              @case ('week') {
                @if (entry.score === 1) {
                  <span class="score" i18n="@@ranking.wordsOne">1 word</span>
                } @else {
                  <span class="score" i18n="@@ranking.words">{{ entry.score }} words</span>
                }
              }
              @case ('streak') {
                @if (entry.score === 1) {
                  <span class="score" i18n="@@ranking.daysOne">1 day</span>
                } @else {
                  <span class="score" i18n="@@ranking.days">{{ entry.score }} days</span>
                }
              }
              @default {
                @if (entry.score === 1) {
                  <span class="score" i18n="@@ranking.scoreOne">1 guess</span>
                } @else {
                  <span class="score" i18n="@@ranking.score">{{ entry.score }} guesses</span>
                }
              }
            }
            <span class="time">
              @if (leaderboard().period !== 'streak') {
                {{ time(entry.durationSeconds) }}
              }
            </span>
          </li>
        }
      </ol>
      @if (leaderboard().players === 1) {
        <p class="muted" i18n="@@ranking.playersOne">1 player ranked</p>
      } @else {
        <p class="muted" i18n="@@ranking.players">{{ leaderboard().players }} players ranked</p>
      }
    } @else {
      @switch (leaderboard().period) {
        @case ('week') {
          <p class="muted" i18n="@@ranking.emptyWeek">No account has found a word this week yet.</p>
        }
        @case ('streak') {
          <p class="muted" i18n="@@ranking.emptyStreak">No streak is running right now.</p>
        }
        @default {
          <p class="muted" i18n="@@ranking.empty">No account has found today's word yet.</p>
        }
      }
    }

    @if (!signedIn()) {
      <p>
        <a routerLink="/register" i18n="@@ranking.join"
          >Create an account to appear in the ranking</a
        >
      </p>
    }
  `,
  styleUrl: './daily-ranking.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DailyRanking {
  readonly leaderboard = input.required<LeaderboardDto>();
  readonly signedIn = input(false);
  readonly heading = input(true);

  /** The top, then the player on their own line when they are ranked further down. */
  protected readonly rows = computed<LeaderboardEntryDto[]>(() => {
    const { top, me } = this.leaderboard();
    return me && !top.some((entry) => entry.isMe) ? [...top, me] : top;
  });

  protected time(seconds: number): string {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const rest = String(seconds % 60).padStart(2, '0');
    return hours ? `${hours}:${String(minutes).padStart(2, '0')}:${rest}` : `${minutes}:${rest}`;
  }
}
