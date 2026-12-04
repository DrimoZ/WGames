import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { Auth } from '../core/auth';
import { Button } from '../ui/button/button';
import { Notice } from '../ui/notice/notice';
import { accountMessage } from './account-error';
import { AccountShowcase } from './account-showcase';

/**
 * The token from the mailed link, read from the URL fragment (never sent to a server) and then
 * wiped from the address bar so it does not stay in the history.
 */
export function takeLinkToken(): string | null {
  const token = new URLSearchParams(location.hash.slice(1)).get('token');
  if (token) history.replaceState(history.state, '', location.pathname);
  return token;
}

@Component({
  selector: 'wg-reset-password-page',
  imports: [AccountShowcase, Button, Notice, RouterLink],
  template: `
    <main>
      <div class="form-side">
        <h1 i18n="@@reset.title">Choose a new password</h1>
        @if (token) {
          <p class="lead" i18n="@@reset.lead">
            Every device will be signed out: sign in again with the new one.
          </p>
          <form (submit)="submit($event)">
            <label>
              <span i18n="@@profile.newPassword">New password</span>
              <input
                #password
                name="password"
                type="password"
                autocomplete="new-password"
                required
                minlength="12"
                aria-describedby="password-hint"
              />
              <span id="password-hint" class="hint" i18n="@@register.passwordHint">
                At least 12 characters, with a lowercase letter, an uppercase letter and a digit.
              </span>
            </label>
            <label class="show">
              <input
                type="checkbox"
                (change)="password.type = $any($event.target).checked ? 'text' : 'password'"
              />
              <span i18n="@@account.showPassword">Show password</span>
            </label>
            @if (error(); as message) {
              <wg-notice tone="error">{{ message }}</wg-notice>
            }
            <button
              wgButton
              variant="primary"
              type="submit"
              [disabled]="busy()"
              i18n="@@reset.submit"
            >
              Save the password
            </button>
          </form>
        } @else {
          <wg-notice tone="error" i18n="@@reset.noLink"
            >This link is incomplete. Ask for a new one.</wg-notice
          >
        }
        <p><a routerLink="/forgot-password" i18n="@@reset.again">Ask for a new link</a></p>
      </div>
      <wg-account-showcase />
    </main>
  `,
  styleUrl: './account-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ResetPasswordPage {
  private readonly auth = inject(Auth);
  private readonly router = inject(Router);

  protected readonly token = takeLinkToken();
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);

  protected async submit(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    const form = new FormData(event.target as HTMLFormElement);
    this.busy.set(true);
    this.error.set(null);
    try {
      await this.auth.resetPassword(this.token!, String(form.get('password')));
      // Every device was signed out, this one included if it was signed in.
      if (this.auth.user()) await this.auth.logout();
      await this.router.navigateByUrl('/login', {
        state: { notice: $localize`:@@reset.done:Password changed. Sign in with the new one` },
      });
    } catch (error) {
      this.error.set(accountMessage(error));
    } finally {
      this.busy.set(false);
    }
  }
}
