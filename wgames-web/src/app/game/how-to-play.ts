import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterNextRender,
  viewChild,
} from '@angular/core';
import { Button } from '../ui/button/button';
import { Tile, TileState } from '../ui/tile/tile';

const SEEN_KEY = 'wgames.rulesSeen';

type Example = { word: string; marked: number; state: TileState; text: string };

/** The rules, from a "?" button in the header. Opens by itself on the first visit. */
@Component({
  selector: 'wg-how-to-play',
  imports: [Button, Tile],
  template: `
    <button
      class="open"
      type="button"
      aria-haspopup="dialog"
      aria-label="How to play"
      i18n-aria-label="@@rules.open"
      (click)="dialog().nativeElement.showModal()"
    >
      ?
    </button>

    <dialog #rules aria-labelledby="rules-title" (click)="closeOnBackdrop($event)">
      <div class="panel">
        <h2 id="rules-title" i18n="@@rules.title">How to play</h2>
        <p i18n="@@rules.goal">
          Find the hidden word in 6 guesses. Each guess must be a real word with the right number of
          letters.
        </p>
        <p i18n="@@rules.marks">After each guess, every letter gets a mark:</p>

        @for (example of examples; track example.word) {
          <div class="example">
            <div class="row">
              @for (letter of letters(example.word); track $index) {
                <wg-tile
                  [letter]="letter"
                  [state]="$index === example.marked ? example.state : 'typed'"
                />
              }
            </div>
            <p>{{ example.text }}</p>
          </div>
        }

        <p i18n="@@rules.daily">
          A new word of the day comes every day at midnight, Paris time. Free play has no limit.
        </p>

        <form method="dialog">
          <button wgButton variant="primary" i18n="@@rules.play">Play</button>
        </form>
      </div>
    </dialog>
  `,
  styleUrl: './how-to-play.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HowToPlay {
  protected readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('rules');

  // The example words follow the language, so they are translated like the rest.
  protected readonly examples: Example[] = [
    {
      word: $localize`:@@rules.correctWord:PLANT`,
      marked: 0,
      state: 'correct',
      text: $localize`:@@rules.correct:Filled: the letter is in the word, in the right spot.`,
    },
    {
      word: $localize`:@@rules.presentWord:HOUSE`,
      marked: 1,
      state: 'present',
      text: $localize`:@@rules.present:Circled: the letter is in the word, in another spot.`,
    },
    {
      word: $localize`:@@rules.absentWord:TRAIN`,
      marked: 2,
      state: 'absent',
      text: $localize`:@@rules.absent:Struck through: the letter is not in the word.`,
    },
  ];

  constructor() {
    afterNextRender(() => {
      if (readSeen()) return;
      writeSeen();
      this.dialog().nativeElement.showModal();
    });
  }

  protected letters(word: string): string[] {
    return [...word];
  }

  /** The panel fills the dialog, so a click on the dialog itself is on the backdrop. */
  protected closeOnBackdrop(event: MouseEvent): void {
    if (event.target === this.dialog().nativeElement) this.dialog().nativeElement.close();
  }
}

function readSeen(): boolean {
  try {
    return localStorage.getItem(SEEN_KEY) === 'true';
  } catch {
    // Without storage the rules would open on every visit: better not at all.
    return true;
  }
}

function writeSeen(): void {
  try {
    localStorage.setItem(SEEN_KEY, 'true');
  } catch {
    // Blocked storage: readSeen already keeps the rules closed.
  }
}
