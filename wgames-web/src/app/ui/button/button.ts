import { ChangeDetectionStrategy, Component, input } from '@angular/core';

export type ButtonVariant = 'primary' | 'secondary' | 'quiet' | 'danger';

/**
 * `<button wgButton>` or `<a wgButton>`. One primary button per screen, at most.
 */
@Component({
  selector: 'button[wgButton], a[wgButton]',
  template: '<ng-content />',
  styleUrl: './button.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[attr.data-variant]': 'variant()',
  },
})
export class Button {
  readonly variant = input<ButtonVariant>('secondary');
}
