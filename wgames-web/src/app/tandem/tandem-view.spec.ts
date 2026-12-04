import type { TandemSessionDto } from '@wgames/shared';
import { formatDuration, nextMark, restoreGrid, tandemShareText } from './tandem-view';

describe('tandem view', () => {
  it('cycles a cell through the two marks', () => {
    expect(['.', '0', '1'].map(nextMark)).toEqual(['0', '1', '.']);
  });

  it('keeps a saved grid only when it agrees with the givens', () => {
    expect(restoreGrid('01.1', '0...')).toBe('01.1');
    expect(restoreGrid('11.1', '0...')).toBe('0...');
    expect(restoreGrid('0<>1', '0...')).toBe('0...');
    expect(restoreGrid(null, '0...')).toBe('0...');
  });

  it('shares the number and the time', () => {
    expect(formatDuration(75)).toBe('1:15');
    expect(formatDuration(3671)).toBe('1:01:11');
    const session = { puzzleNumber: 4, score: 134 } as TandemSessionDto;
    expect(tandemShareText(session, 'u')).toBe('Tandem #4 in 2:14\n\nu');
  });
});
