import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Button } from '../ui/button/button';
import { Tile } from '../ui/tile/tile';

/** Any address the app does not know. */
@Component({
  selector: 'wg-not-found-page',
  imports: [Button, RouterLink, Tile],
  template: `
    <main>
      <div class="word" aria-hidden="true">
        <wg-tile letter="4" state="absent" [revealOrder]="0" />
        <wg-tile letter="0" state="absent" [revealOrder]="1" />
        <wg-tile letter="4" state="absent" [revealOrder]="2" />
      </div>
      <h1 i18n="@@notFound.title">This word is not in our list</h1>
      <p class="muted" i18n="@@notFound.lead">
        The page you are looking for does not exist, or not anymore.
      </p>
      <a wgButton variant="primary" routerLink="/" i18n="@@notFound.home">Back to today's games</a>
    </main>
  `,
  styles: `
    main {
      display: grid;
      justify-items: center;
      gap: var(--space-4);
      max-inline-size: 36rem;
      margin-inline: auto;
      padding: var(--space-12) var(--page-gutter);
      text-align: center;
    }

    .word {
      --tile-size: clamp(4rem, 18vw, 6rem);

      display: flex;
      gap: var(--tile-gap);
      margin-block-end: var(--space-4);
    }

    h1 {
      font-size: clamp(var(--text-xl), 5vw, var(--text-2xl));
    }

    .muted {
      color: var(--color-text-muted);
    }

    [wgButton] {
      margin-block-start: var(--space-3);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NotFoundPage {}
