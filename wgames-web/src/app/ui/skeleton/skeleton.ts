import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

/** Grey bars where content is loading, the same on every page. */
@Component({
  selector: 'wg-skeleton',
  template: `
    <span class="visually-hidden" i18n="@@state.loading">Loading…</span>
    @for (line of lines(); track line) {
      <i aria-hidden="true"></i>
    }
  `,
  styles: `
    :host {
      display: grid;
      gap: var(--space-3);
    }

    i {
      block-size: var(--skeleton-height, 2.75rem);
      border-radius: var(--radius-control);
      background: linear-gradient(
        90deg,
        var(--color-surface-hover) 25%,
        var(--color-border) 50%,
        var(--color-surface-hover) 75%
      );
      background-size: 300% 100%;
      animation: shimmer 1.4s linear infinite;
    }

    // The last bar is shorter, like the end of a paragraph.
    i:last-child:not(:first-of-type) {
      inline-size: 60%;
    }

    @keyframes shimmer {
      from {
        background-position: 100% 0;
      }
      to {
        background-position: -200% 0;
      }
    }

    @media (prefers-reduced-motion: reduce) {
      i {
        animation: none;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { role: 'status' },
})
export class Skeleton {
  readonly count = input(3);
  protected readonly lines = computed(() => [...Array(this.count()).keys()]);
}
