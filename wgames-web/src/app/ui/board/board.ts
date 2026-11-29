import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { Tile, TileState } from '../tile/tile';

export type BoardTile = { letter: string; state: TileState };

/**
 * The grid of guesses. Tiles shrink to fit the width of the board and the height of the screen.
 */
@Component({
  selector: 'wg-board',
  imports: [Tile],
  template: `
    <div class="board" [style.--cols]="cols()" [style.--rows]="rows().length">
      @for (row of rows(); track $index; let r = $index) {
        <div
          class="board-row"
          role="group"
          [attr.aria-label]="rowLabel(r)"
          [class.shake]="r === shakeRow()"
        >
          @for (tile of row; track $index; let i = $index) {
            <wg-tile
              [letter]="tile.letter"
              [state]="tile.state"
              [revealOrder]="i"
              [celebrate]="r === winRow()"
            />
          }
        </div>
      }
    </div>
  `,
  styles: `
    :host {
      display: block;
      container-type: inline-size;
    }

    .board {
      /* Declared here, not on :root, so --cols and --rows come from this board. */
      --tile-size: min(
        72px,
        calc((100cqi - (var(--cols) - 1) * var(--tile-gap)) / var(--cols)),
        calc(
          (100dvh - var(--board-reserved-height, 290px) - (var(--rows) - 1) * var(--tile-gap)) /
            var(--rows)
        )
      );

      display: grid;
      gap: var(--tile-gap);
      justify-content: center;
    }

    .board-row {
      display: flex;
      gap: var(--tile-gap);
    }

    .shake {
      animation: shake var(--duration-reveal) var(--ease-out);
    }

    @keyframes shake {
      20%,
      60% {
        transform: translateX(-6px);
      }
      40%,
      80% {
        transform: translateX(6px);
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Board {
  readonly rows = input.required<BoardTile[][]>();
  readonly cols = input(5);
  /** Row to shake, to show a refused guess. */
  readonly shakeRow = input<number | null>(null);
  /** The row that found the word, celebrated once revealed. */
  readonly winRow = input<number | null>(null);

  protected rowLabel(index: number): string {
    return $localize`:@@board.row:Guess ${index + 1}:index: of ${this.rows().length}:total:`;
  }
}
