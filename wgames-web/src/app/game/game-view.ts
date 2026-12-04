import { DEFAULT_SKIN, encodeShareCode, type Skin } from '@wgames/shared';
import { environment } from '../../environments/environment';
import type { LetterResult, LexiqSessionDto } from '@wgames/shared';
import type { BoardTile } from '../ui/board/board';
import type { KeyboardKey } from '../ui/keyboard/keyboard';
import { ApiError } from '../core/api';

/** Played rows, then the row being typed, then empty rows up to the last attempt. */
export function buildRows(session: LexiqSessionDto, typed: string): BoardTile[][] {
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

const SHARE_MARKS: Record<LetterResult, string> = { correct: '🟨', present: '🔴', absent: '⬜' };

/**
 * The result to share, without the letters: "Lexiq #42 (FR) 4/6" then one line of marks per guess.
 * Same on every interface language, it is read by friends who may use another one.
 */
export function shareText(session: LexiqSessionDto, url: string): string {
  const name = session.mode === 'hardcore' ? 'Lexiq hard' : 'Lexiq';
  const number = session.puzzleNumber === null ? '' : ` #${session.puzzleNumber}`;
  const score = session.status === 'won' ? session.score : 'X';
  const grid = session.guesses.map(({ result }) =>
    result.map((state) => SHARE_MARKS[state]).join(''),
  );

  return [
    `${name}${number} (${session.language.toUpperCase()}) ${score}/${session.maxAttempts}`,
    '',
    ...grid,
    '',
    url,
  ].join('\n');
}

const MARK_VALUES: Record<LetterResult, number> = { absent: 0, present: 1, correct: 2 };

/**
 * The short link of a shared result: its preview shows the score and the marks, opening it leads to the
 * game. A skin other than the default one colors the preview image.
 */
export function shareUrl(
  session: LexiqSessionDto,
  slug: string,
  skin: Skin = DEFAULT_SKIN,
): string {
  const code = encodeShareCode({
    number: session.puzzleNumber,
    language: session.language,
    grid: session.guesses.map(({ result }) => result.map((state) => MARK_VALUES[state])),
    skin: skin === DEFAULT_SKIN ? undefined : skin,
  });
  // The site serves /s itself; in development the API does, on its own port.
  return `${environment.shareBaseUrl || location.origin}/s/${slug}/${code}`;
}

/**
 * Whether Enter belongs to the focused control rather than to the word being typed. A dialog opener gets
 * the focus back when its dialog closes: with letters typed, Enter means the word.
 */
export function keepsOwnEnter(target: EventTarget | null, typing: boolean): boolean {
  const control = target instanceof Element ? target.closest('button, a[href]') : null;
  return control !== null && !(typing && control.getAttribute('aria-haspopup') === 'dialog');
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
  const { code, details } = error instanceof ApiError ? error : new ApiError('UNKNOWN');

  const letter = details['letter'];

  switch (code) {
    case 'UNKNOWN_WORD':
      return $localize`:@@error.unknownWord:Not in our word list`;
    case 'ALREADY_GUESSED':
      return $localize`:@@error.alreadyGuessed:You already tried this word`;
    case 'WRONG_LENGTH':
      return $localize`:@@error.wrongLength:The word has ${details['expected']}:count: letters`;
    case 'HARD_MODE_VIOLATION':
      return typeof details['position'] === 'number'
        ? $localize`:@@error.hardModePosition:${letter}:letter: must stay in position ${details['position'] + 1}:position:`
        : $localize`:@@error.hardModeLetter:Use the letter ${letter}:letter:`;
    case 'SESSION_FINISHED':
      return $localize`:@@error.sessionFinished:This game is over`;
    case 'SESSION_CHANGED':
      return $localize`:@@error.sessionChanged:This game moved on in another tab, here it is`;
    case 'RATE_LIMITED':
      return $localize`:@@error.rateLimited:Slow down a little, then try again`;
    case 'TOO_SHORT':
      return $localize`:@@error.tooShort:A word has ${details['minimum']}:count: letters or more`;
    case 'MISSING_CENTER':
      return $localize`:@@error.missingCenter:Use the center letter, ${letter}:letter:`;
    case 'WRONG_LETTERS':
      return $localize`:@@error.wrongLetters:Only the letters of the grid`;
    case 'DAILY_WORD_MISSING':
      return $localize`:@@error.dailyWordMissing:No word of the day yet, try again in a moment`;
    case 'NETWORK':
      return $localize`:@@error.network:Can't reach the server. Check your connection and try again`;
    default:
      return $localize`:@@error.unknown:Something went wrong, try again`;
  }
}

/**
 * Seconds left before the next word of the day, at midnight Paris time. A clock change during
 * the night makes that day 23 or 25 hours long, which the wall clock alone would miss.
 */
export function secondsUntilParisMidnight(now: Date = new Date()): number {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Paris',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now);
  const part = (type: string) => Number(parts.find((p) => p.type === type)!.value);

  const wallClockLeft = 86_400 - (part('hour') * 3600 + part('minute') * 60 + part('second'));
  const later = new Date(now.getTime() + wallClockLeft * 1000);
  return wallClockLeft + (parisOffsetMinutes(now) - parisOffsetMinutes(later)) * 60;
}

/** "05:12:33". */
export function formatCountdown(seconds: number): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${pad(Math.floor(seconds / 3600))}:${pad(Math.floor((seconds % 3600) / 60))}:${pad(seconds % 60)}`;
}

function parisOffsetMinutes(date: Date): number {
  const name = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Europe/Paris',
    timeZoneName: 'longOffset',
  })
    .formatToParts(date)
    .find((p) => p.type === 'timeZoneName')!.value;
  const [, sign, hours, minutes] = /GMT([+-])(\d{2}):(\d{2})/.exec(name) ?? ['', '+', '0', '0'];
  return (sign === '-' ? -1 : 1) * (Number(hours) * 60 + Number(minutes));
}
