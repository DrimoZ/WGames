import { ChangeDetectionStrategy, Component, inject, output } from '@angular/core';
import type { Language } from '@wgames/shared';
import { RouterLink } from '@angular/router';
import { Ads } from '../core/ads';
import { Auth } from '../core/auth';
import { APP_LANGUAGE, chooseLanguage, LANGUAGE_NAMES } from '../core/language';
import { ThemePreference, ThemeService } from '../core/theme.service';
import { Button } from '../ui/button/button';
import { Sound } from './sound';

/** Theme and contrast, from a gear button in the game header. A native dialog keeps focus and Escape right. */
@Component({
  selector: 'wg-settings-dialog',
  imports: [Button, RouterLink],
  template: `
    <button
      class="open"
      type="button"
      aria-haspopup="dialog"
      aria-label="Settings"
      i18n-aria-label="@@settings.open"
      (click)="dialog.showModal()"
    >
      <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
        <path
          d="M12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Zm7.4-2.1.1-1.4-.1-1.4 2-1.6-2-3.4-2.4 1a7.6 7.6 0 0 0-2.4-1.4L14.2 2h-4.4l-.4 2.7c-.9.3-1.7.8-2.4 1.4l-2.4-1-2 3.4 2 1.6-.1 1.4.1 1.4-2 1.6 2 3.4 2.4-1c.7.6 1.5 1.1 2.4 1.4l.4 2.7h4.4l.4-2.7c.9-.3 1.7-.8 2.4-1.4l2.4 1 2-3.4-2-1.6Z"
          fill="none"
          stroke="currentColor"
          stroke-width="1.6"
          stroke-linejoin="round"
        />
      </svg>
    </button>

    <dialog #dialog aria-labelledby="settings-title" (click)="closeOnBackdrop($event, dialog)">
      <div class="panel">
        <h2 id="settings-title" i18n="@@settings.title">Settings</h2>

        <fieldset>
          <legend i18n="@@language.label">Language</legend>
          @for (option of languages; track option) {
            <label [attr.lang]="option">
              <input
                type="radio"
                name="language"
                [checked]="option === language"
                (change)="chooseLanguage(option)"
              />
              {{ languageNames[option] }}
            </label>
          }
        </fieldset>

        <fieldset>
          <legend i18n="@@settings.theme">Theme</legend>
          @for (option of themes; track option.value) {
            <label>
              <input
                type="radio"
                name="theme"
                [checked]="theme.theme() === option.value"
                (change)="theme.theme.set(option.value)"
              />
              {{ option.label }}
            </label>
          }
        </fieldset>

        <label>
          <input
            type="checkbox"
            [checked]="theme.highContrast()"
            (change)="theme.highContrast.set(!theme.highContrast())"
          />
          <span i18n="@@settings.highContrast">High contrast</span>
        </label>
        <label>
          <input type="checkbox" [checked]="sound.enabled()" (change)="sound.toggle()" />
          <span i18n="@@settings.sound">Sounds</span>
        </label>

        @if (ads.enabled()) {
          <fieldset>
            <legend i18n="@@settings.ads">Ads</legend>
            @if (auth.user(); as user) {
              <label>
                <input type="checkbox" [checked]="!user.adsOff" (change)="toggleAds(user.adsOff)" />
                <span i18n="@@settings.showAds">Show ads (they keep WGames free)</span>
              </label>
            } @else {
              <p class="muted" i18n="@@settings.adsAccount">
                With an account, you can turn ads off, for free.
              </p>
            }
            @if (ads.show()) {
              <label>
                <input
                  type="checkbox"
                  [checked]="ads.consent() === 'granted'"
                  (change)="ads.setConsent(ads.consent() === 'granted' ? 'refused' : 'granted')"
                />
                <span i18n="@@settings.adCookies">Let the ad network use cookies</span>
              </label>
            }
          </fieldset>
        }

        @if (auth.user(); as user) {
          <section class="account" aria-labelledby="settings-account">
            <h3 id="settings-account" i18n="@@settings.account">Account</h3>
            <p i18n="@@settings.signedInAs">Signed in as {{ user.displayName }}</p>
            <button
              wgButton
              type="button"
              (click)="dialog.close(); signOut.emit()"
              i18n="@@account.signOut"
            >
              Sign out
            </button>
          </section>
        }

        <p class="links">
          <a routerLink="/legal" (click)="dialog.close()" i18n="@@footer.legal">Legal notice</a>
          <a routerLink="/terms" (click)="dialog.close()" i18n="@@footer.terms">Terms of use</a>
          <a routerLink="/privacy" (click)="dialog.close()" i18n="@@settings.privacy">Privacy</a>
          <a routerLink="/credits" (click)="dialog.close()" i18n="@@settings.credits">Credits</a>
        </p>

        <form method="dialog">
          <button wgButton variant="primary" i18n="@@settings.close">Close</button>
        </form>
      </div>
    </dialog>
  `,
  styleUrl: './settings-dialog.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SettingsDialog {
  protected readonly theme = inject(ThemeService);
  protected readonly sound = inject(Sound);
  protected readonly auth = inject(Auth);
  protected readonly ads = inject(Ads);
  protected readonly language = inject(APP_LANGUAGE);
  protected readonly languages = Object.keys(LANGUAGE_NAMES) as Language[];
  protected readonly languageNames = LANGUAGE_NAMES;
  protected readonly chooseLanguage = chooseLanguage;

  /** The page signs out, it also has to restart the game as a guest. */
  readonly signOut = output<void>();

  protected readonly themes: { value: ThemePreference; label: string }[] = [
    { value: 'system', label: $localize`:@@settings.themeSystem:Same as the device` },
    { value: 'light', label: $localize`:@@settings.themeLight:Light` },
    { value: 'dark', label: $localize`:@@settings.themeDark:Dark` },
  ];

  protected toggleAds(adsOff: boolean): void {
    this.ads.setAdsOff(!adsOff).catch(() => undefined);
  }

  /**
   * The panel fills the dialog, so a click on the dialog itself is on the backdrop.
   * Returns nothing on purpose: a `false` from a template handler would cancel the click.
   */
  protected closeOnBackdrop(event: MouseEvent, dialog: HTMLDialogElement): void {
    if (event.target === dialog) dialog.close();
  }
}
