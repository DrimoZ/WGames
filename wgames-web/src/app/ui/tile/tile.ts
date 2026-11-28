import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

export type TileState = 'empty' | 'typed' | 'correct' | 'present' | 'absent';

const STATE_LABELS: Record<TileState, string> = {
  empty: 'empty',
  typed: 'typed',
  correct: 'correct',
  present: 'in the word, wrong spot',
  absent: 'not in the word',
};

/**
 * One letter of the board. Each result has its own mark, so the state never relies on color alone:
 * filled for correct, circled for present, struck through for absent.
 */
@Component({
  selector: 'wg-tile',
  templateUrl: './tile.html',
  styleUrl: './tile.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    role: 'img',
    '[attr.data-state]': 'state()',
    '[attr.aria-label]': 'label()',
    '[style.--reveal-order]': 'revealOrder()',
  },
})
export class Tile {
  readonly letter = input('');
  readonly state = input<TileState>('empty');
  /** Position in the row, used to stagger the reveal animation. */
  readonly revealOrder = input(0);

  protected readonly label = computed(() =>
    this.letter() ? `${this.letter()}, ${STATE_LABELS[this.state()]}` : STATE_LABELS.empty,
  );
}
