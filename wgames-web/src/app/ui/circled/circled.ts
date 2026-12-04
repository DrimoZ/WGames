import { ChangeDetectionStrategy, Component } from '@angular/core';

/** Circles its content with the red pen, the mark of a letter in the word: used on streak numbers. */
@Component({
  selector: 'wg-circled',
  template: `
    <ng-content />
    <svg viewBox="0 0 100 60" preserveAspectRatio="none" aria-hidden="true">
      <path
        d="M60 6C84 8 96 18 94 32 92 48 72 56 48 55 22 54 5 46 6 30 7 16 26 6 52 5 62 4 70 6 76 9"
      />
    </svg>
  `,
  styles: `
    :host {
      position: relative;
      display: inline-block;
      padding-inline: 0.2em;
    }

    svg {
      position: absolute;
      inset: -0.16em -0.12em;
      inline-size: calc(100% + 0.24em);
      block-size: calc(100% + 0.32em);
      overflow: visible;
      fill: none;
      stroke: var(--state-present-mark);
      stroke-width: 3px;
      stroke-linecap: round;
      animation: draw 700ms var(--ease-out) 150ms both;
    }

    path {
      vector-effect: non-scaling-stroke;
    }

    @keyframes draw {
      from {
        clip-path: inset(0 100% 0 0);
      }
      to {
        clip-path: inset(0);
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Circled {}
