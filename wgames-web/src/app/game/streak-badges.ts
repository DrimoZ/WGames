import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** Streak lengths of the word of the day that earn a badge. */
export const STREAK_BADGES = [3, 7, 30, 100] as const;

/** The badge a win just earned: the streak reached one of the lengths today. */
export function newBadge(currentStreak: number): number | null {
  return STREAK_BADGES.find((days) => days === currentStreak) ?? null;
}

/** Every badge, earned ones filled in, the others drawn as an empty outline. */
@Component({
  selector: 'wg-streak-badges',
  template: `
    <ul>
      @for (days of badges; track days) {
        <li [class.earned]="best() >= days">
          <span class="medal" aria-hidden="true">{{ days }}</span>
          <span class="label">
            <span i18n="@@badges.days">{{ days }}-day streak</span>
            @if (best() < days) {
              <span class="visually-hidden" i18n="@@badges.locked">, not earned yet</span>
            }
          </span>
        </li>
      }
    </ul>
  `,
  styles: `
    ul {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-4);
      margin: 0;
      padding: 0;
      list-style: none;
    }

    li {
      display: grid;
      justify-items: center;
      gap: var(--space-1);
      inline-size: 5.5rem;
      color: var(--color-text-muted);
      font-size: var(--text-sm);
      text-align: center;
    }

    .medal {
      display: grid;
      place-items: center;
      inline-size: 3.5rem;
      aspect-ratio: 1;
      border: var(--border-width) dashed var(--color-border-strong);
      border-radius: var(--radius-tile);
      font-size: var(--text-lg);
      font-weight: 700;
    }

    // Not by color alone: an earned badge is filled and solid, a missing one dashed.
    .earned {
      color: var(--color-text);
      font-weight: 700;
    }

    .earned .medal {
      border-style: solid;
      border-color: var(--state-correct-edge);
      background: var(--state-correct-bg);
      color: var(--state-correct-text);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StreakBadges {
  /** Longest streak of the word of the day. */
  readonly best = input.required<number>();
  protected readonly badges = STREAK_BADGES;
}
