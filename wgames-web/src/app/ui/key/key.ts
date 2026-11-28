import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { tileStateLabel } from '../tile/tile';

export type KeyState = 'unused' | 'correct' | 'present' | 'absent';

/**
 * On-screen keyboard key, on a native button: `<button wgKey letter="a" state="present">A</button>`.
 */
@Component({
  selector: 'button[wgKey]',
  template: '<ng-content />',
  styleUrl: './key.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    type: 'button',
    '[attr.data-state]': 'state()',
    '[attr.data-wide]': 'wide() || null',
    '[attr.aria-label]': 'label()',
  },
})
export class Key {
  /** Letter announced to screen readers. Leave empty for action keys. */
  readonly letter = input('');
  /** Accessible name of an action key drawn as an icon. Without it, the key's text is read. */
  readonly name = input<string | null>(null);
  readonly state = input<KeyState>('unused');
  readonly wide = input(false);

  // A static aria-label on the button would be overwritten by this binding, hence `name`.
  protected readonly label = computed(() => {
    const letter = this.letter().toUpperCase();
    const state = this.state();
    if (!letter) return this.name();
    return state === 'unused' ? letter : `${letter}, ${tileStateLabel(state)}`;
  });
}
