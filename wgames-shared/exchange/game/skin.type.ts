/** Board skins: the colors of the marks, earned with the streak of a word of the day. Shapes never change. */
export const SKINS = [
    { id: 'highlighter', streak: 0 },
    { id: 'chalk', streak: 3 },
    { id: 'stamp', streak: 7 },
    { id: 'forest', streak: 30 },
    { id: 'ink', streak: 100 },
] as const;

export type Skin = (typeof SKINS)[number]['id'];

export const DEFAULT_SKIN: Skin = 'highlighter';

export const isSkin = (value: unknown): value is Skin => SKINS.some((skin) => skin.id === value);

/** Whether a best streak of `bestStreak` days has earned this skin. */
export const hasEarnedSkin = (skin: Skin, bestStreak: number): boolean =>
    bestStreak >= SKINS.find((entry) => entry.id === skin)!.streak;
