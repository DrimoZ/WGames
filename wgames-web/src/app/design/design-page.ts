import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import type { EvaluatedGuess } from '@wgames/shared';
import { ThemePreference, ThemeService } from '../core/theme.service';
import { Board, BoardTile } from '../ui/board/board';
import { Button } from '../ui/button/button';
import { Circled } from '../ui/circled/circled';
import { Keyboard, keyStatesFrom } from '../ui/keyboard/keyboard';
import { Notice } from '../ui/notice/notice';
import { Skeleton } from '../ui/skeleton/skeleton';
import { Tile } from '../ui/tile/tile';

// Target word: LIVRE. The second guess shows how a repeated letter is scored.
const GUESSES: EvaluatedGuess[] = [
  { guess: 'VOILE', result: ['present', 'absent', 'present', 'present', 'correct'] },
  { guess: 'LEVRE', result: ['correct', 'absent', 'correct', 'correct', 'correct'] },
];

const BOARD: BoardTile[][] = [
  ...GUESSES.map(({ guess, result }) =>
    [...guess].map((letter, i) => ({ letter, state: result[i]! })),
  ),
  row('LI'),
  row(''),
  row(''),
  row(''),
];

/**
 * Living reference of the design system, served at /design.
 */
@Component({
  selector: 'wg-design-page',
  imports: [Board, Button, Circled, Keyboard, Notice, Skeleton, Tile],
  templateUrl: './design-page.html',
  styleUrl: './design-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DesignPage {
  protected readonly themeService = inject(ThemeService);

  protected readonly themes: { value: ThemePreference; label: string }[] = [
    { value: 'system', label: 'System' },
    { value: 'light', label: 'Light' },
    { value: 'dark', label: 'Dark' },
  ];

  protected readonly board = signal(BOARD);
  protected readonly keyStates = keyStatesFrom(GUESSES);

  protected readonly colorTokens = [
    { name: '--color-bg', usage: 'Page background' },
    { name: '--color-surface', usage: 'Tiles and areas on top of the background' },
    { name: '--color-text', usage: 'Text, ink' },
    { name: '--color-text-muted', usage: 'Secondary text' },
    { name: '--color-action', usage: 'Primary action' },
    { name: '--state-correct-bg', usage: 'Correct letter' },
    { name: '--state-present-mark', usage: 'Letter in the wrong spot, errors' },
    { name: '--state-absent-mark', usage: 'Letter not in the word' },
  ];

  protected readonly textSizes = ['--text-2xl', '--text-xl', '--text-lg', '--text-md', '--text-sm'];
  protected readonly spaces = [
    '--space-1',
    '--space-2',
    '--space-3',
    '--space-4',
    '--space-5',
    '--space-6',
    '--space-8',
  ];

  /** Re-creates the board so the reveal animation plays again. */
  protected replay(): void {
    this.board.set([]);
    requestAnimationFrame(() => this.board.set(BOARD));
  }
}

function row(typed: string): BoardTile[] {
  return Array.from({ length: 5 }, (_, i) =>
    typed[i] ? { letter: typed[i], state: 'typed' } : { letter: '', state: 'empty' },
  );
}
