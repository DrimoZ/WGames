import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

export type TileState = 'empty' | 'typed' | 'correct' | 'present' | 'absent';

/** What a screen reader says about a letter's state, on the board, the keyboard or in announcements. */
export function tileStateLabel(state: TileState): string {
  switch (state) {
    case 'empty':
      return $localize`:@@letter.empty:empty`;
    case 'typed':
      return $localize`:@@letter.typed:typed`;
    case 'correct':
      return $localize`:@@letter.correct:correct`;
    case 'present':
      return $localize`:@@letter.present:in the word, wrong spot`;
    case 'absent':
      return $localize`:@@letter.absent:not in the word`;
  }
}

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
    '[attr.data-celebrate]': "celebrate() ? '' : null",
  },
})
export class Tile {
  readonly letter = input('');
  readonly state = input<TileState>('empty');
  /** Position in the row, used to stagger the reveal animation. */
  readonly revealOrder = input(0);
  /** In the winning row: hops once after the reveal. */
  readonly celebrate = input(false);

  protected readonly label = computed(() =>
    this.letter() ? `${this.letter()}, ${tileStateLabel(this.state())}` : tileStateLabel('empty'),
  );
}
