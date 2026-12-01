import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Ads } from '../core/ads';

/**
 * A small ad, out of the game: under a result, or in the side panel. Takes no room when ads are off.
 * ponytail: an empty labelled box until an ad network is picked, its tag goes in `.space`,
 * never personalised: cookies only when `ads.consent()` is 'granted', limited ads otherwise.
 */
@Component({
  selector: 'wg-ad-slot',
  template: `
    @if (ads.show()) {
      <aside class="ad" aria-label="Advertisement" i18n-aria-label="@@ads.label">
        <span class="label" aria-hidden="true" i18n="@@ads.tag">Ad</span>
        <div class="space"></div>
      </aside>
    }
  `,
  styles: `
    .ad {
      display: grid;
      gap: var(--space-1);
    }

    .label {
      color: var(--color-text-muted);
      font-size: var(--text-sm);
      text-transform: uppercase;
      letter-spacing: 0.08em;
    }

    .space {
      min-block-size: 100px;
      border: 1px dashed var(--color-border);
      border-radius: 8px;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdSlot {
  protected readonly ads = inject(Ads);
}
