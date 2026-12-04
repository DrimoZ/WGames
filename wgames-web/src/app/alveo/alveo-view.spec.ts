import type { AlveoSessionDto } from '@wgames/shared';
import { alveoShareText, levelOf } from './alveo-view';

const at = (points: number) => ({ points, goal: 30, commonPoints: 100 });

describe('alveo levels', () => {
  it('go from the start to every common word, through the goal of the day', () => {
    expect([0, 10, 30, 50, 70, 100].map((points) => levelOf(at(points)))).toEqual([
      'start',
      'warm',
      'goal',
      'great',
      'brilliant',
      'complete',
    ]);
    expect(levelOf(at(29))).toBe('warm');
  });
});

describe('alveo share', () => {
  it('shows the level and counts, never the words', () => {
    const session = {
      ...at(31),
      puzzleNumber: 4,
      language: 'fr',
      words: [
        { word: 'ORIENTA', points: 14 },
        { word: 'TRAIN', points: 5 },
      ],
    } as AlveoSessionDto;

    const text = alveoShareText(session, 'https://wgames.example/play/alveo-daily');

    expect(text).toBe(
      'Alveo #4 (FR) Goal reached\n31 points, 2 words, 🟨\n\nhttps://wgames.example/play/alveo-daily',
    );
    expect(text).not.toContain('TRAIN');
  });
});
