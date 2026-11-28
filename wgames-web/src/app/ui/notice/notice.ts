import { ChangeDetectionStrategy, Component, input } from '@angular/core';

export type NoticeTone = 'neutral' | 'error';

/**
 * Short message announced to screen readers, like "Not in the word list" or "Result copied".
 */
@Component({
  selector: 'wg-notice',
  template: '<ng-content />',
  styleUrl: './notice.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[attr.role]': "tone() === 'error' ? 'alert' : 'status'",
    '[attr.data-tone]': 'tone()',
  },
})
export class Notice {
  readonly tone = input<NoticeTone>('neutral');
}
