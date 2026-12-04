import type { TandemSessionDto } from '@wgames/shared';

/** The day whose grid the player has put a mark on, for the home page's button. */
export const STARTED_KEY = 'wgames.tandem.started';

/** What a tap does to a free cell: empty, then the square, then the ring, then empty again. */
export const nextMark = (mark: string) => (mark === '.' ? '0' : mark === '0' ? '1' : '.');

/** A grid kept in the browser, or the givens when it is missing or does not match them. */
export function restoreGrid(saved: string | null, givens: string): string {
  const fits =
    saved?.length === givens.length &&
    /^[01.]+$/.test(saved) &&
    [...givens].every((mark, i) => mark === '.' || saved[i] === mark);
  return fits ? saved! : givens;
}

export function formatDuration(seconds: number): string {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const rest = String(seconds % 60).padStart(2, '0');
  return hours ? `${hours}:${String(minutes).padStart(2, '0')}:${rest}` : `${minutes}:${rest}`;
}

/** The grid number and the time, never the marks. English, like the other shared results. */
export function tandemShareText(session: TandemSessionDto, url: string): string {
  return `Tandem #${session.puzzleNumber} in ${formatDuration(session.score ?? 0)}\n\n${url}`;
}
