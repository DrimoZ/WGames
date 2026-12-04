import type { EvaluatedGuess, LexiqSessionDto } from '@wgames/shared';
import { ApiError } from '../core/api';
import {
  buildRows,
  formatCountdown,
  keepsOwnEnter,
  keyFromEvent,
  messageFor,
  secondsUntilParisMidnight,
  shareText,
  shareUrl,
} from './game-view';

function session(overrides: Partial<LexiqSessionDto>): LexiqSessionDto {
  return {
    id: 's1',
    gameId: 'g1',
    status: 'playing',
    language: 'fr',
    dateKey: '2026-11-28',
    startedAt: '2026-11-28T08:00:00.000Z',
    endedAt: null,
    score: null,
    mode: 'daily',
    wordLength: 5,
    maxAttempts: 6,
    attempts: 0,
    guesses: [],
    puzzleNumber: 1,
    answer: null,
    ...overrides,
  };
}

describe('buildRows', () => {
  it('shows played rows, the typed row, then empty rows', () => {
    const rows = buildRows(
      session({
        attempts: 1,
        guesses: [{ guess: 'GIFLE', result: ['correct', 'absent', 'absent', 'absent', 'present'] }],
      }),
      'GE',
    );

    expect(rows.length).toBe(6);
    expect(rows[0]![4]).toEqual({ letter: 'E', state: 'present' });
    expect(rows[1]!.map((tile) => tile.state)).toEqual([
      'typed',
      'typed',
      'empty',
      'empty',
      'empty',
    ]);
    expect(rows[2]!.every((tile) => tile.state === 'empty')).toBe(true);
  });

  it('has no typing row once the game is over', () => {
    const won = session({
      status: 'won',
      attempts: 1,
      guesses: [{ guess: 'GERER', result: Array(5).fill('correct') }],
    });
    expect(
      buildRows(won, 'XX')
        .flat()
        .some((tile) => tile.state === 'typed'),
    ).toBe(false);
  });

  it('keeps blank rows for the guesses hardcore mode hides', () => {
    const rows = buildRows(
      session({
        mode: 'hardcore',
        attempts: 3,
        guesses: [{ guess: 'GIFLE', result: Array(5).fill('absent') }],
      }),
      '',
    );
    expect(rows[2]![0]).toEqual({ letter: 'G', state: 'absent' });
    expect(rows[0]![0]!.state).toBe('empty');
  });
});

describe('keepsOwnEnter', () => {
  const element = (html: string) => {
    const host = document.createElement('div');
    host.innerHTML = html;
    return host.firstElementChild;
  };

  it('leaves Enter to buttons and links, but to the word when a dialog opener kept the focus', () => {
    const opener = element('<button aria-haspopup="dialog">?</button>');
    expect(keepsOwnEnter(element('<a href="/">x</a>'), true)).toBe(true);
    expect(keepsOwnEnter(element('<button>Erase</button>'), true)).toBe(true);
    expect(keepsOwnEnter(opener, false)).toBe(true);
    expect(keepsOwnEnter(opener, true)).toBe(false);
    expect(keepsOwnEnter(element('<div></div>'), true)).toBe(false);
  });
});

describe('keyFromEvent', () => {
  it('reads letters, Enter and Backspace', () => {
    expect(keyFromEvent({ key: 'g' })).toBe('G');
    expect(keyFromEvent({ key: 'Enter' })).toBe('enter');
    expect(keyFromEvent({ key: 'Backspace' })).toBe('backspace');
  });

  it('reads an accented letter as its base letter', () => {
    expect(keyFromEvent({ key: 'é' })).toBe('E');
    expect(keyFromEvent({ key: 'ç' })).toBe('C');
  });

  it('ignores everything else', () => {
    expect(keyFromEvent({ key: '1' })).toBeNull();
    expect(keyFromEvent({ key: 'Shift' })).toBeNull();
    expect(keyFromEvent({ key: 'œ' })).toBeNull();
  });
});

describe('messageFor', () => {
  it('turns API codes into short messages', () => {
    expect(messageFor(new ApiError('UNKNOWN_WORD'))).toBe('Not in our word list');
    expect(messageFor(new ApiError('WRONG_LENGTH', { expected: 7 }))).toBe(
      'The word has 7 letters',
    );
  });

  it('says which hint hard mode is missing', () => {
    expect(messageFor(new ApiError('HARD_MODE_VIOLATION', { letter: 'E', position: 4 }))).toBe(
      'E must stay in position 5',
    );
    expect(messageFor(new ApiError('HARD_MODE_VIOLATION', { letter: 'V' }))).toBe(
      'Use the letter V',
    );
  });

  it('falls back on a generic message', () => {
    expect(messageFor(new Error('boom'))).toBe('Something went wrong, try again');
  });
});

describe('shareText', () => {
  const guesses: EvaluatedGuess[] = [
    { guess: 'GIFLE', result: ['correct', 'absent', 'absent', 'absent', 'present'] },
    { guess: 'GELER', result: ['correct', 'correct', 'correct', 'correct', 'correct'] },
  ];

  it('shows the grid number, language, score and marks, never the letters', () => {
    const text = shareText(
      session({ status: 'won', score: 2, attempts: 2, puzzleNumber: 42, guesses, answer: 'GELER' }),
      'https://wgames.example',
    );

    expect(text).toBe('Lexiq #42 (FR) 2/6\n\n🟨⬜⬜⬜🔴\n🟨🟨🟨🟨🟨\n\nhttps://wgames.example');
    expect(text).not.toContain('GELER');
  });

  it('links to a preview made of marks only', () => {
    const url = shareUrl(
      session({ status: 'won', puzzleNumber: 42, guesses, answer: 'GELER' }),
      'lexiq-daily-5',
    );
    expect(url).toMatch(/\/s\/lexiq-daily-5\/42-fr-[0-9a-z]{4}$/);
    expect(url).not.toContain('GELER');
  });

  it('scores a lost game X and names hard mode', () => {
    const text = shareText(
      session({ status: 'lost', mode: 'hardcore', puzzleNumber: null, language: 'en' }),
      'u',
    );
    expect(text.split('\n')[0]).toBe('Lexiq hard (EN) X/6');
  });
});

describe('secondsUntilParisMidnight', () => {
  it('counts down to midnight in Paris, summer and winter', () => {
    expect(secondsUntilParisMidnight(new Date('2026-06-20T21:59:00Z'))).toBe(60);
    expect(secondsUntilParisMidnight(new Date('2026-12-31T22:00:00Z'))).toBe(3600);
  });

  it('adds the hour given back when summer time ends that night', () => {
    // 00:30 in Paris on 25 October, clocks go back at 03:00: 24.5 hours until midnight.
    expect(secondsUntilParisMidnight(new Date('2026-10-24T22:30:00Z'))).toBe(88_200);
  });

  it('formats hours, minutes and seconds', () => {
    expect(formatCountdown(5 * 3600 + 12 * 60 + 33)).toBe('05:12:33');
    expect(formatCountdown(59)).toBe('00:00:59');
  });
});
