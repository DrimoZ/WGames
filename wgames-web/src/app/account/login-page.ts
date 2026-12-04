import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { Auth } from '../core/auth';
import { Button } from '../ui/button/button';
import { Notice } from '../ui/notice/notice';
import { accountMessage } from './account-error';
import { AccountShowcase } from './account-showcase';

@Component({
  selector: 'wg-login-page',
  imports: [AccountShowcase, Button, Notice, RouterLink],
  template: `
    <main>
      <div class="form-side">
        <h1 i18n="@@login.title">Sign in</h1>
        <p class="lead" i18n="@@login.lead">Find your stats and streaks on every device.</p>
        @if (notice) {
          <wg-notice>{{ notice }}</wg-notice>
        }

        <form (submit)="submit($event)">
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
              autocomplete="current-password"
              required
            />
            <a class="hint" routerLink="/forgot-password" i18n="@@login.forgot"
              >Forgot your password?</a
            >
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
            i18n="@@login.submit"
          >
            Sign in
          </button>
        </form>

        <p>
          <span i18n="@@login.noAccount">No account yet?</span>
          {{ ' ' }}
          <a routerLink="/register" i18n="@@login.register">Create one</a>
        </p>
      </div>
      <wg-account-showcase />
    </main>
  `,
  styleUrl: './account-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LoginPage {
  private readonly auth = inject(Auth);
  private readonly router = inject(Router);

  /** Set by the profile page after a change that signed every device out. */
  protected readonly notice: string | null = history.state?.notice ?? null;
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);

  protected async submit(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    const form = new FormData(event.target as HTMLFormElement);

    this.busy.set(true);
    this.error.set(null);
    try {
      await this.auth.login(String(form.get('email')), String(form.get('password')));
      await this.router.navigateByUrl('/');
    } catch (error) {
      this.error.set(accountMessage(error));
    } finally {
      this.busy.set(false);
    }
  }
}
