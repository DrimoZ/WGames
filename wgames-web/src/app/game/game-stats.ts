import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import type { GameStatsDto } from '@wgames/shared';
import { formatDuration } from '../tandem/tandem-view';

/** A player's results under a finished game: totals, streaks and wins by number of guesses. */
@Component({
  selector: 'wg-game-stats',
  template: `
    <dl class="totals">
      @if (solved()) {
        <div>
          <dt i18n="@@stats.solved">Grids solved</dt>
          <dd>{{ stats().won }}</dd>
        </div>
      } @else if (goals()) {
        <div>
          <dt i18n="@@stats.goals">Goals reached</dt>
          <dd>{{ stats().won }}</dd>
        </div>
      } @else {
        <div>
          <dt i18n="@@stats.played">Played</dt>
          <dd>{{ stats().played }}</dd>
        </div>
        <div>
          <dt i18n="@@stats.winRate">Wins</dt>
          <dd>{{ winRate() }}%</dd>
        </div>
      }
      @if (solved() && stats().bestScore !== null) {
        <div>
          <dt i18n="@@stats.bestTime">Best time</dt>
          <dd>{{ bestTime() }}</dd>
        </div>
      }
      <div>
        <dt i18n="@@stats.currentStreak">Streak</dt>
        <dd>{{ stats().currentStreak }}</dd>
      </div>
      <div>
        <dt i18n="@@stats.bestStreak">Best streak</dt>
        <dd>{{ stats().bestStreak }}</dd>
      </div>
    </dl>

    @if (!goals() && !solved()) {
      <h3 i18n="@@stats.distribution">Wins by number of guesses</h3>
      <ol class="distribution">
        @for (count of stats().distribution; track $index) {
          <li [class.current]="$index + 1 === highlight()" [class.empty]="count === 0">
            <span class="guesses">{{ $index + 1 }}</span>
            <span class="bar" [style.--share]="count / widest()">{{ count }}</span>
            @if ($index + 1 === highlight()) {
              <span class="visually-hidden" i18n="@@stats.thisGame">, this game</span>
            }
          </li>
        }
      </ol>
    }
  `,
  styleUrl: './game-stats.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GameStats {
  readonly stats = input.required<GameStatsDto>();
  /** Number of guesses of the game just won, its bar is marked. */
  readonly highlight = input<number | null>(null);
  /** Alveo: a day is either reached or not, without a number of guesses. */
  readonly goals = input(false);
  /** Tandem: the same, counted as grids solved. */
  readonly solved = input(false);

  protected readonly bestTime = computed(() => formatDuration(this.stats().bestScore ?? 0));
  protected readonly winRate = computed(() => {
    const { played, won } = this.stats();
    return played ? Math.round((won / played) * 100) : 0;
  });
  protected readonly widest = computed(() => Math.max(1, ...this.stats().distribution));
}
