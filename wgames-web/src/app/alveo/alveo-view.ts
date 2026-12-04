import type { AlveoSessionDto } from '@wgames/shared';

export type Level = 'start' | 'warm' | 'goal' | 'great' | 'brilliant' | 'complete';

/** Where the points stand, as shares of what the common words are worth. The goal is the API's. */
export function levelOf({
  points,
  goal,
  commonPoints,
}: Pick<AlveoSessionDto, 'points' | 'goal' | 'commonPoints'>): Level {
  if (points >= commonPoints) return 'complete';
  if (points >= commonPoints * 0.7) return 'brilliant';
  if (points >= commonPoints * 0.5) return 'great';
  if (points >= goal) return 'goal';
  return points >= commonPoints * 0.1 ? 'warm' : 'start';
}

export function levelName(level: Level): string {
  switch (level) {
    case 'start':
      return $localize`:@@alveo.levelStart:Just starting`;
    case 'warm':
      return $localize`:@@alveo.levelWarm:Warming up`;
    case 'goal':
      return $localize`:@@alveo.levelGoal:Goal reached`;
    case 'great':
      return $localize`:@@alveo.levelGreat:Great`;
    case 'brilliant':
      return $localize`:@@alveo.levelBrilliant:Brilliant`;
    case 'complete':
      return $localize`:@@alveo.levelComplete:Every common word's worth`;
  }
}

export const isPangram = (word: string) => new Set(word).size === 7;

/** Read by friends who may use another language, like the shared Lexiq results. */
const SHARED_LEVELS: Record<Level, string> = {
  start: 'Just starting',
  warm: 'Warming up',
  goal: 'Goal reached',
  great: 'Great',
  brilliant: 'Brilliant',
  complete: 'Complete',
};

/** The level and the count, never the words. One mark per word that used all seven letters. */
export function alveoShareText(session: AlveoSessionDto, url: string): string {
  const pangrams = session.words.filter(({ word }) => isPangram(word)).length;
  return [
    `Alveo #${session.puzzleNumber} (${session.language.toUpperCase()}) ${SHARED_LEVELS[levelOf(session)]}`,
    `${session.points} points, ${session.words.length} words${pangrams ? `, ${'🟨'.repeat(pangrams)}` : ''}`,
    '',
    url,
  ].join('\n');
}
