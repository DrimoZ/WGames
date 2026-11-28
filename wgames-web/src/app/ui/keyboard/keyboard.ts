import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import type { EvaluatedGuess } from '@wgames/shared';
import { Key, KeyState } from '../key/key';

export type KeyboardKey = string | 'enter' | 'backspace';
export type KeyStates = Partial<Record<string, KeyState>>;
export type KeyboardLayout = 'azerty' | 'qwerty';

const LAYOUTS: Record<KeyboardLayout, string[][]> = {
  azerty: [[...'AZERTYUIOP'], [...'QSDFGHJKLM'], [...'WXCVBN']],
  qwerty: [[...'QWERTYUIOP'], [...'ASDFGHJKL'], [...'ZXCVBNM']],
};
const STATE_RANK: Record<KeyState, number> = { unused: 0, absent: 1, present: 2, correct: 3 };

/** Best known state of each letter: a letter found once stays correct on the keyboard. */
export function keyStatesFrom(guesses: EvaluatedGuess[]): KeyStates {
  const states: KeyStates = {};
  for (const { guess, result } of guesses) {
    [...guess].forEach((letter, i) => {
      const state = result[i]!;
      if (STATE_RANK[state] > STATE_RANK[states[letter] ?? 'unused']) states[letter] = state;
    });
  }
  return states;
}

/**
 * On-screen keyboard in the layout of the game's language. Enter and Delete sit at both ends
 * of the last row, so fixing a typo never submits the guess.
 */
@Component({
  selector: 'wg-keyboard',
  imports: [Key],
  template: `
    @for (keys of rows(); track $index; let last = $last) {
      <div class="row">
        @if (last) {
          <button
            wgKey
            [wide]="true"
            [disabled]="disabled()"
            (click)="pressed.emit('enter')"
            i18n="@@keyboard.enter"
          >
            Enter
          </button>
        }
        @for (letter of keys; track letter) {
          <button
            wgKey
            [letter]="letter"
            [state]="states()[letter] ?? 'unused'"
            [disabled]="disabled()"
            (click)="pressed.emit(letter)"
          >
            {{ letter }}
          </button>
        }
        @if (last) {
          <button
            wgKey
            [wide]="true"
            [name]="deleteName"
            [disabled]="disabled()"
            (click)="pressed.emit('backspace')"
          >
            <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
              <path
                d="M9 5h11v14H9l-6-7z M12 9l5 6 M17 9l-5 6"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                stroke-linejoin="round"
                stroke-linecap="round"
              />
            </svg>
          </button>
        }
      </div>
    }
  `,
  styles: `
    :host {
      display: grid;
      gap: var(--key-gap);
      inline-size: 100%;
      max-inline-size: var(--game-max-width);
    }

    .row {
      display: flex;
      justify-content: center;
      gap: var(--key-gap);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  // A clicked key must not keep the focus, or the next physical Enter would press it again.
  host: { '(mousedown)': '$event.preventDefault()' },
})
export class Keyboard {
  readonly layout = input<KeyboardLayout>('azerty');
  readonly states = input<KeyStates>({});
  readonly disabled = input(false);
  readonly pressed = output<KeyboardKey>();

  protected readonly rows = computed(() => LAYOUTS[this.layout()]);
  protected readonly deleteName = $localize`:@@keyboard.delete:Delete`;
}
