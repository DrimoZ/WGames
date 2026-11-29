import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  output,
  signal,
} from '@angular/core';
import { formatCountdown, secondsUntilParisMidnight } from './game-view';

/** Time left before the next word of the day. Tells the page when it is there. */
@Component({
  selector: 'wg-next-word-countdown',
  template: `<p role="timer" i18n="@@game.nextWordIn">Next word in {{ remaining() }}</p>`,
  styles: `
    p {
      margin: 0;
      color: var(--color-text-muted);
      font-variant-numeric: tabular-nums;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NextWordCountdown {
  /** Midnight passed in Paris: today's word is a new one. */
  readonly due = output<void>();

  private readonly seconds = signal(secondsUntilParisMidnight());
  protected readonly remaining = computed(() => formatCountdown(this.seconds()));

  constructor() {
    const timer = setInterval(() => {
      const next = secondsUntilParisMidnight();
      // The count only goes up when it starts over after midnight.
      if (next > this.seconds()) this.due.emit();
      this.seconds.set(next);
    }, 1000);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }
}
