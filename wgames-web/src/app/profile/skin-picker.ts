import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { DEFAULT_SKIN, SKINS, type Skin } from '@wgames/shared';
import { accountMessage } from '../account/account-error';
import { Auth } from '../core/auth';
import { SKIN_NAMES } from '../game/skins';
import { Notice } from '../ui/notice/notice';

/** The board skins, each previewed in its own colors. The ones the streak has not earned yet are locked. */
@Component({
  selector: 'wg-skin-picker',
  imports: [Notice],
  template: `
    <p i18n="@@skins.lead">
      Earned with your streak. Only the colors change: the marks keep their shapes.
    </p>
    <ul class="skins">
      @for (skin of skins; track skin.id) {
        <li>
          <button
            type="button"
            class="skin"
            [attr.data-skin]="skin.id"
            [attr.aria-pressed]="current() === skin.id"
            [disabled]="best() < skin.streak || busy()"
            (click)="choose(skin.id)"
          >
            <span class="preview" aria-hidden="true"
              ><i class="correct">W</i><i class="present">O</i><i class="absent">R</i
              ><i class="correct">D</i></span
            >
            <span class="name">{{ names[skin.id] }}</span>
            @if (best() < skin.streak) {
              <span class="state" i18n="@@skins.locked">{{ skin.streak }}-day streak</span>
            } @else if (current() === skin.id) {
              <span class="state" i18n="@@skins.current">In use</span>
            }
          </button>
        </li>
      }
    </ul>
    @if (error(); as message) {
      <wg-notice tone="error">{{ message }}</wg-notice>
    }
  `,
  styleUrl: './skin-picker.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SkinPicker {
  private readonly auth = inject(Auth);

  /** Longest streak of a word of the day. */
  readonly best = input.required<number>();

  protected readonly skins = SKINS;
  protected readonly names = SKIN_NAMES;
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);

  protected current(): Skin {
    return this.auth.user()?.skin ?? DEFAULT_SKIN;
  }

  protected async choose(skin: Skin): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    try {
      await this.auth.updateProfile({ skin });
    } catch (error) {
      this.error.set(accountMessage(error));
    } finally {
      this.busy.set(false);
    }
  }
}
