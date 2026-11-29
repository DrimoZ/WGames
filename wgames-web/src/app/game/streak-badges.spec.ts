import { newBadge } from './streak-badges';

describe('newBadge', () => {
  it('is earned on the day the streak reaches a badge length, not after', () => {
    expect(newBadge(3)).toBe(3);
    expect(newBadge(100)).toBe(100);
    expect(newBadge(4)).toBeNull();
    expect(newBadge(0)).toBeNull();
  });
});
