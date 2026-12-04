import { ChangeDetectionStrategy, Component } from '@angular/core';
import { Tile, TileState } from '../ui/tile/tile';

type Cell = { letter: string; state: TileState };

const word = (letters: string, states: string): Cell[] =>
  [...letters].map((letter, i) => ({
    letter,
    state: ({ c: 'correct', p: 'present', a: 'absent' } as const)[states[i] as 'c' | 'p' | 'a'],
  }));

/** Beside the sign in and sign up forms: a game playing out, and what an account keeps. */
@Component({
  selector: 'wg-account-showcase',
  imports: [Tile],
  template: `
    <div class="board" aria-hidden="true">
      @for (row of rows; track $index; let r = $index) {
        <div class="row">
          @for (cell of row; track $index; let c = $index) {
            <wg-tile
              [letter]="cell.letter"
              [state]="cell.state"
              [revealOrder]="r * 5 + c"
              [celebrate]="r === rows.length - 1"
            />
          }
        </div>
      }
    </div>

    <h2 i18n="@@profile.perksTitle">What an account keeps</h2>
    <ul>
      <li>
        <i class="correct" aria-hidden="true"></i>
        <span i18n="@@profile.perkStreak">Your streak and your record, on every device</span>
      </li>
      <li>
        <i class="present" aria-hidden="true"></i>
        <span i18n="@@profile.perkCalendar">A calendar of every word of the day you played</span>
      </li>
      <li>
        <i class="absent" aria-hidden="true"></i>
        <span i18n="@@profile.perkRanking">Your name in the rankings</span>
      </li>
    </ul>
  `,
  styles: `
    :host {
      display: grid;
      align-content: center;
      gap: var(--space-6);
      padding: var(--space-8);
      border: 1px solid var(--color-border);
      border-radius: var(--radius-card);
      background: var(--color-surface);
    }

    .board {
      --tile-size: clamp(2.5rem, 4vw, 3.5rem);

      display: grid;
      gap: var(--tile-gap);
      justify-content: center;
      margin-block-end: var(--space-2);
    }

    .row {
      display: flex;
      gap: var(--tile-gap);
    }

    h2 {
      font-size: var(--text-xl);
    }

    ul {
      display: grid;
      gap: var(--space-4);
      margin: 0;
      padding: 0;
      list-style: none;
    }

    li {
      display: flex;
      align-items: center;
      gap: var(--space-3);
    }

    i {
      flex: none;
      inline-size: 1.75rem;
      aspect-ratio: 1;
      border: 2px solid var(--color-border);
      border-radius: 5px;
    }

    .correct {
      border-color: var(--state-correct-bg);
      background: var(--state-correct-bg);
    }

    .present {
      border-color: var(--state-present-mark);
      border-radius: 50%;
    }

    .absent {
      background: linear-gradient(
        to top right,
        transparent calc(50% - 1px),
        var(--state-absent-mark) calc(50% - 1px) calc(50% + 1px),
        transparent calc(50% + 1px)
      );
    }

    // Phones: the form first, the perks under it, without the game.
    @media (max-width: 47.99rem) {
      :host {
        padding: var(--space-6);
      }

      .board {
        display: none;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AccountShowcase {
  /** Three guesses reaching LEXIQ: I and E circled first, then the word. */
  protected readonly rows = [
    word('PIANO', 'apaaa'),
    word('LIGNE', 'cpaap'),
    word('LEXIQ', 'ccccc'),
  ];
}
