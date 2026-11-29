import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { LeaderboardDto, LeaderboardEntryDto } from '@wgames/shared';

/** Today's winners under a finished daily game. Guests are invited to create an account to appear. */
@Component({
  selector: 'wg-daily-ranking',
  imports: [RouterLink],
  template: `
    <h3 i18n="@@ranking.title">Today's ranking</h3>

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
            @if (entry.score === 1) {
              <span class="score" i18n="@@ranking.scoreOne">1 guess</span>
            } @else {
              <span class="score" i18n="@@ranking.score">{{ entry.score }} guesses</span>
            }
            <span class="time">{{ time(entry.durationSeconds) }}</span>
          </li>
        }
      </ol>
      @if (leaderboard().players === 1) {
        <p class="muted" i18n="@@ranking.playersOne">1 player ranked today</p>
      } @else {
        <p class="muted" i18n="@@ranking.players">
          {{ leaderboard().players }} players ranked today
        </p>
      }
    } @else {
      <p class="muted" i18n="@@ranking.empty">No account has found today's word yet.</p>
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

  /** The top, then the player on their own line when they are ranked further down. */
  protected readonly rows = computed<LeaderboardEntryDto[]>(() => {
    const { top, me } = this.leaderboard();
    return me && !top.some((entry) => entry.isMe) ? [...top, me] : top;
  });

  protected time(seconds: number): string {
    const minutes = Math.floor(seconds / 60);
    return `${minutes}:${String(seconds % 60).padStart(2, '0')}`;
  }
}
