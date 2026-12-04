import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { Auth } from '../core/auth';
import { Button } from '../ui/button/button';
import { Notice } from '../ui/notice/notice';
import { accountMessage } from './account-error';
import { AccountShowcase } from './account-showcase';

@Component({
  selector: 'wg-register-page',
  imports: [AccountShowcase, Button, Notice, RouterLink],
  template: `
    <main>
      <div class="form-side">
        <h1 i18n="@@register.title">Create an account</h1>
        <p class="lead" i18n="@@register.lead">
          The games you already played on this device stay yours.
        </p>

        <form (submit)="submit($event)">
          <label>
            <span i18n="@@register.name">Name shown to other players</span>
            <input
              name="displayName"
              autocomplete="nickname"
              required
              minlength="2"
              maxlength="80"
            />
          </label>
          <label>
            <span i18n="@@account.email">Email</span>
            <input name="email" type="email" autocomplete="email" required />
          </label>
          <label>
            <span i18n="@@account.password">Password</span>
            <input
              #password
              name="password"
              type="password"
              autocomplete="new-password"
              required
              minlength="12"
              maxlength="128"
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
            i18n="@@register.submit"
          >
            Create my account
          </button>
        </form>

        <p>
          <span i18n="@@register.haveAccount">Already have an account?</span>
          {{ ' ' }}
          <a routerLink="/login" i18n="@@register.login">Sign in</a>
        </p>
      </div>
      <wg-account-showcase />
    </main>
  `,
  styleUrl: './account-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RegisterPage {
  private readonly auth = inject(Auth);
  private readonly router = inject(Router);

  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);

  protected async submit(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    const form = new FormData(event.target as HTMLFormElement);

    this.busy.set(true);
    this.error.set(null);
    try {
      await this.auth.register(
        String(form.get('email')),
        String(form.get('displayName')).trim(),
        String(form.get('password')),
      );
      await this.router.navigateByUrl('/');
    } catch (error) {
      this.error.set(accountMessage(error));
    } finally {
      this.busy.set(false);
    }
  }
}
