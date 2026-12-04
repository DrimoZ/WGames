import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Auth } from '../core/auth';
import { Button } from '../ui/button/button';
import { Notice } from '../ui/notice/notice';
import { accountMessage } from './account-error';
import { AccountShowcase } from './account-showcase';

/** Asks for a reset link. The answer is the same whether the account exists or not. */
@Component({
  selector: 'wg-forgot-password-page',
  imports: [AccountShowcase, Button, Notice, RouterLink],
  template: `
    <main>
      <div class="form-side">
        <h1 i18n="@@forgot.title">Forgot your password?</h1>
        <p class="lead" i18n="@@forgot.lead">
          Give your email: if an account uses it, a link to choose a new password is on its way.
        </p>

        @if (sent()) {
          <wg-notice i18n="@@forgot.sent">
            If an account uses this address, the email is on its way. The link works for one hour.
            Check your spam too.
          </wg-notice>
        } @else {
          <form (submit)="submit($event)">
            <label>
              <span i18n="@@account.email">Email</span>
              <input name="email" type="email" autocomplete="email" required />
            </label>
            @if (error(); as message) {
              <wg-notice tone="error">{{ message }}</wg-notice>
            }
            <button
              wgButton
              variant="primary"
              type="submit"
              [disabled]="busy()"
              i18n="@@forgot.submit"
            >
              Send the link
            </button>
          </form>
        }

        <p><a routerLink="/login" i18n="@@forgot.back">Back to sign in</a></p>
      </div>
      <wg-account-showcase />
    </main>
  `,
  styleUrl: './account-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ForgotPasswordPage {
  private readonly auth = inject(Auth);

  protected readonly busy = signal(false);
  protected readonly sent = signal(false);
  protected readonly error = signal<string | null>(null);

  protected async submit(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    const form = new FormData(event.target as HTMLFormElement);
    this.busy.set(true);
    this.error.set(null);
    try {
      await this.auth.forgotPassword(String(form.get('email')));
      this.sent.set(true);
    } catch (error) {
      this.error.set(accountMessage(error));
    } finally {
      this.busy.set(false);
    }
  }
}
