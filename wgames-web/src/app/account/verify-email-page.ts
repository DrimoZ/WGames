import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Auth } from '../core/auth';
import { Button } from '../ui/button/button';
import { Notice } from '../ui/notice/notice';
import { accountMessage } from './account-error';
import { takeLinkToken } from './reset-password-page';

/** Opened from the mailed link: confirms the address right away. */
@Component({
  selector: 'wg-verify-email-page',
  imports: [Button, Notice, RouterLink],
  template: `
    <main class="page">
      <h1 i18n="@@verify.title">Confirm your email</h1>
      @switch (state()) {
        @case ('busy') {
          <p class="muted" i18n="@@state.loading">Loading…</p>
        }
        @case ('done') {
          <wg-notice i18n="@@verify.done">Your email is confirmed. Thank you!</wg-notice>
          <a wgButton variant="primary" routerLink="/" i18n="@@verify.play">Play</a>
        }
        @default {
          <wg-notice tone="error">{{ state() }}</wg-notice>
          <p class="muted" i18n="@@verify.again">You can ask for a new link from your profile.</p>
          <a wgButton routerLink="/profile" i18n="@@nav.profile">Profile</a>
        }
      }
    </main>
  `,
  styles: `
    .page {
      display: grid;
      justify-items: start;
      gap: var(--space-4);
      max-inline-size: 36rem;
      margin-inline: auto;
      padding: var(--space-8) var(--page-gutter) var(--space-12);
    }

    .muted {
      margin: 0;
      color: var(--color-text-muted);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class VerifyEmailPage {
  /** 'busy', 'done', or the error message. */
  protected readonly state = signal('busy');

  constructor() {
    const token = takeLinkToken();
    if (!token) {
      this.state.set($localize`:@@reset.noLink:This link is incomplete. Ask for a new one.`);
      return;
    }
    inject(Auth)
      .verifyEmail(token)
      .then(() => this.state.set('done'))
      .catch((error: unknown) => this.state.set(accountMessage(error)));
  }
}
