import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { ThemePreference, ThemeService } from '../core/theme.service';
import { Button } from '../ui/button/button';
import { Key, KeyState } from '../ui/key/key';
import { Notice } from '../ui/notice/notice';
import { Tile, TileState } from '../ui/tile/tile';

type DemoTile = { letter: string; state: TileState };

// Target word: LIVRE. The second guess shows how a repeated letter is scored.
const BOARD: DemoTile[][] = [
  row('voile', 'present', 'absent', 'present', 'present', 'correct'),
  row('levre', 'correct', 'absent', 'correct', 'correct', 'correct'),
  row('li', 'typed', 'typed'),
  row(''),
  row(''),
  row(''),
];

const STATE_RANK: Record<KeyState, number> = { unused: 0, absent: 1, present: 2, correct: 3 };

/**
 * Living reference of the design system, served at /design.
 */
@Component({
  selector: 'wg-design-page',
  imports: [Button, Key, Notice, Tile],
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

  protected readonly keyboardRows = [[...'azertyuiop'], [...'qsdfghjklm'], [...'wxcvbn']];
  protected readonly board = signal(BOARD);
  protected readonly keyStates = computed(() => keyStatesFrom(this.board()));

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

function row(word: string, ...states: TileState[]): DemoTile[] {
  return Array.from({ length: 5 }, (_, i) => ({
    letter: word[i] ?? '',
    state: states[i] ?? 'empty',
  }));
}

function keyStatesFrom(board: DemoTile[][]): Partial<Record<string, KeyState>> {
  const states: Partial<Record<string, KeyState>> = {};
  for (const tile of board.flat()) {
    if (tile.state === 'empty' || tile.state === 'typed') continue;
    const current = states[tile.letter] ?? 'unused';
    if (STATE_RANK[tile.state] > STATE_RANK[current]) states[tile.letter] = tile.state;
  }
  return states;
}
