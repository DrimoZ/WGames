import { ChangeDetectionStrategy, Component, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Button } from '../ui/button/button';
import { Tile } from '../ui/tile/tile';

const WELCOMED_KEY = 'wgames.welcomed';

/** Whether the welcome was closed on this browser. Private mode: shown again, nothing breaks. */
export function readWelcomed(): boolean {
  try {
    return localStorage.getItem(WELCOMED_KEY) === 'true';
  } catch {
    return false;
  }
}

/** The game in one line and three tiles, for someone who never played. */
@Component({
  selector: 'wg-welcome',
  imports: [Button, RouterLink, Tile],
  template: `
    <section class="card" aria-labelledby="welcome-title">
      <div class="text">
        <h2 id="welcome-title" i18n="@@welcome.title">One word a day, six tries to find it</h2>
        <p class="muted" i18n="@@welcome.lead">After each try, every letter gets a mark:</p>
      </div>
      <ul>
        <li>
          <wg-tile letter="L" state="correct" [revealOrder]="0" />
          <span i18n="@@welcome.correct">in the right spot</span>
        </li>
        <li>
          <wg-tile letter="E" state="present" [revealOrder]="1" />
          <span i18n="@@welcome.present">in the word, elsewhere</span>
        </li>
        <li>
          <wg-tile letter="X" state="absent" [revealOrder]="2" />
          <span i18n="@@welcome.absent">not in the word</span>
        </li>
      </ul>
      <div class="actions">
        <a wgButton variant="primary" routerLink="/play/lexiq-daily-5" i18n="@@home.playDaily"
          >Play today's word</a
        >
        <button wgButton variant="quiet" type="button" (click)="close()" i18n="@@welcome.close">
          Got it
        </button>
      </div>
    </section>
  `,
  styles: `
    section {
      display: grid;
      gap: var(--space-5);
      padding: var(--space-6);
      border-color: var(--color-text);
    }

    h2 {
      font-size: var(--text-xl);
    }

    .text {
      display: grid;
      gap: var(--space-2);
    }

    .muted {
      color: var(--color-text-muted);
    }

    ul {
      --tile-size: 2.75rem;

      display: flex;
      flex-wrap: wrap;
      gap: var(--space-4) var(--space-8);
      margin: 0;
      padding: 0;
      list-style: none;
    }

    li {
      display: flex;
      align-items: center;
      gap: var(--space-3);
      font-weight: 700;
    }

    .actions {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-3);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Welcome {
  readonly closed = output<void>();

  protected close(): void {
    try {
      localStorage.setItem(WELCOMED_KEY, 'true');
    } catch {
      // Private mode: it shows again next time.
    }
    this.closed.emit();
  }
}
