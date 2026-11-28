import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

export type KeyState = 'unused' | 'correct' | 'present' | 'absent';

const STATE_LABELS: Record<KeyState, string> = {
  unused: '',
  correct: ', bien placée',
  present: ', mal placée',
  absent: ', absente',
};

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
  /** Letter announced to screen readers. Leave empty for action keys, their text is used. */
  readonly letter = input('');
  readonly state = input<KeyState>('unused');
  readonly wide = input(false);

  protected readonly label = computed(() =>
    this.letter() ? this.letter().toUpperCase() + STATE_LABELS[this.state()] : null,
  );
}
