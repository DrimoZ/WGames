import type { WordleSessionDto } from '@wgames/shared';
import type { BoardTile } from '../ui/board/board';
import type { KeyboardKey } from '../ui/keyboard/keyboard';
import { GameApiError } from './game-api';

/** Played rows, then the row being typed, then empty rows up to the last attempt. */
export function buildRows(session: WordleSessionDto, typed: string): BoardTile[][] {
  const empty = (): BoardTile[] =>
    Array.from({ length: session.wordLength }, () => ({ letter: '', state: 'empty' }));
  // Hardcore mode only sends the last guess: the earlier ones stay blank.
  const hidden = session.attempts - session.guesses.length;

  const rows: BoardTile[][] = Array.from({ length: hidden }, empty);
  for (const { guess, result } of session.guesses) {
    rows.push([...guess].map((letter, i) => ({ letter, state: result[i]! })));
  }
  if (session.status === 'playing') {
    rows.push(empty().map((tile, i) => (typed[i] ? { letter: typed[i], state: 'typed' } : tile)));
  }
  while (rows.length < session.maxAttempts) rows.push(empty());
  return rows;
}

/** Reads a physical key: accented letters count as their base letter, like on the server. */
export function keyFromEvent(event: Pick<KeyboardEvent, 'key'>): KeyboardKey | null {
  if (event.key === 'Enter') return 'enter';
  if (event.key === 'Backspace') return 'backspace';
  if (!/^\p{L}$/u.test(event.key)) return null;

  const letter = event.key.normalize('NFD').replace(/\p{M}/gu, '').toUpperCase();
  return /^[A-Z]$/.test(letter) ? letter : null;
}

export function messageFor(error: unknown): string {
  const { code, details } = error instanceof GameApiError ? error : new GameApiError('UNKNOWN');

  switch (code) {
    case 'UNKNOWN_WORD':
      return 'Not in our word list';
    case 'ALREADY_GUESSED':
      return 'You already tried this word';
    case 'WRONG_LENGTH':
      return `The word has ${details['expected']} letters`;
    case 'HARD_MODE_VIOLATION':
      return typeof details['position'] === 'number'
        ? `${details['letter']} must stay in position ${details['position'] + 1}`
        : `Use the letter ${details['letter']}`;
    case 'SESSION_FINISHED':
      return 'This game is over';
    case 'SESSION_CHANGED':
      return 'This game moved on in another tab, here it is';
    case 'RATE_LIMITED':
      return 'Slow down a little, then try again';
    case 'DAILY_WORD_MISSING':
      return 'No word of the day yet, try again in a moment';
    case 'NETWORK':
      return "Can't reach the server. Check your connection and try again";
    default:
      return 'Something went wrong, try again';
  }
}
