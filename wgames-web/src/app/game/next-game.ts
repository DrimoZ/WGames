import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Today } from './today';

/** The daily challenge left to play, offered once a game is over. */
@Component({
  selector: 'wg-next-game',
  imports: [RouterLink],
  template: `
    @if (next(); as other) {
      <a [routerLink]="['/play', other.slug]">
        <span>
          <strong i18n="@@game.nextTitle">Keep going with {{ other.name }}</strong>
          <small i18n="@@game.nextLead">Your next challenge of the day</small>
        </span>
        <b i18n="@@home.play">Play</b>
      </a>
    }
  `,
  styles: `
    :host {
      display: block;
      inline-size: 100%;
    }

    a {
      display: flex;
      align-items: center;
      gap: var(--space-4);
      padding: var(--space-4) var(--space-5);
      border: 2px solid var(--color-border);
      border-radius: 16px;
      color: var(--color-text);
      text-align: start;
      text-decoration: none;

      &:hover {
        border-color: var(--color-border-strong);
      }
    }

    span {
      display: grid;
      flex: 1;
      gap: 2px;
    }

    small {
      color: var(--color-text-muted);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NextGame {
  private readonly today = inject(Today);

  /** The game on screen, never offered to itself. */
  readonly current = input.required<string>();

  protected readonly next = computed(() =>
    this.today.challenges().find((game) => game.slug !== this.current() && game.status !== 'done'),
  );
}
