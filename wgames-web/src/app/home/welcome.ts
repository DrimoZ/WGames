import { ChangeDetectionStrategy, Component, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Button } from '../ui/button/button';

const WELCOMED_KEY = 'wgames.welcomed';

/** Whether the welcome was closed on this browser. Private mode: shown again, nothing breaks. */
export function readWelcomed(): boolean {
  try {
    return localStorage.getItem(WELCOMED_KEY) === 'true';
  } catch {
    return false;
  }
}

/** The three games in a line each, for someone who never played. */
@Component({
  selector: 'wg-welcome',
  imports: [Button, RouterLink],
  template: `
    <section class="card" aria-labelledby="welcome-title">
      <h2 id="welcome-title" i18n="@@welcome.title">Three daily games, a few minutes each</h2>
      <ul>
        <li i18n="@@welcome.lexiq"><strong>Lexiq</strong>: find the word in six tries.</li>
        <li i18n="@@welcome.alveo"><strong>Alveo</strong>: make words around the center letter.</li>
        <li i18n="@@welcome.tandem"><strong>Tandem</strong>: fill a grid by deduction.</li>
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
      gap: var(--space-3);
      padding: var(--space-4) var(--space-5);
      border-color: var(--color-text);
    }

    h2 {
      font-size: var(--text-lg);
    }

    ul {
      display: grid;
      gap: var(--space-1);
      margin: 0;
      padding: 0;
      list-style: none;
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
