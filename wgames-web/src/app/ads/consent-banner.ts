import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Ads } from '../core/ads';
import { Button } from '../ui/button/button';

/** Asks once about ad cookies. Refusing is as easy as accepting, and the answer can change in the settings. */
@Component({
  selector: 'wg-consent-banner',
  imports: [Button, RouterLink],
  template: `
    @if (ads.askConsent()) {
      <section class="banner" aria-labelledby="consent-title">
        <div class="text">
          <h2 id="consent-title" i18n="@@consent.title">Ads and cookies</h2>
          <p i18n="@@consent.body">
            A few small ads keep WGames free, never during a game and never personalised. With your
            consent, the ad network may use cookies to limit repeats and fight fraud. Without it, no
            ad cookie at all.
          </p>
          <a routerLink="/privacy" i18n="@@consent.more">Privacy policy</a>
        </div>
        <div class="actions">
          <button
            wgButton
            type="button"
            (click)="ads.setConsent('refused')"
            i18n="@@consent.refuse"
          >
            Refuse
          </button>
          <button
            wgButton
            type="button"
            (click)="ads.setConsent('granted')"
            i18n="@@consent.accept"
          >
            Accept
          </button>
        </div>
      </section>
    }
  `,
  styles: `
    .banner {
      position: fixed;
      inset-inline: var(--page-gutter);
      inset-block-end: var(--space-4);
      z-index: 20;
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-4);
      align-items: end;
      justify-content: space-between;
      max-inline-size: 56rem;
      margin-inline: auto;
      padding: var(--space-4);
      border: 1px solid var(--color-border);
      border-radius: 12px;
      background: var(--color-surface);
      box-shadow: 0 8px 24px rgb(0 0 0 / 0.25);
    }

    /* Above the phone tab bar. */
    @media (max-width: 47.99rem) {
      .banner {
        inset-block-end: calc(4.25rem + env(safe-area-inset-bottom, 0px) + var(--space-2));
      }
    }

    .text {
      display: grid;
      gap: var(--space-2);
      flex: 1 1 22rem;
    }

    h2,
    p {
      margin: 0;
    }

    h2 {
      font-size: var(--text-lg);
    }

    p {
      color: var(--color-text-muted);
    }

    .actions {
      display: flex;
      gap: var(--space-2);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ConsentBanner {
  protected readonly ads = inject(Ads);
}
