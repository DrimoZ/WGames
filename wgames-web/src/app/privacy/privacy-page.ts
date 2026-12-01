import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';

/** What WGames keeps about a player, and the ads. Kept in step with the API and the browser storage keys. */
@Component({
  selector: 'wg-privacy-page',
  imports: [RouterLink],
  template: `
    <main class="page">
      <h1 i18n="@@privacy.title">Privacy</h1>

      <section>
        <h2 i18n="@@privacy.keptTitle">What we keep</h2>
        <p i18n="@@privacy.account">
          With an account: your email, the name you show in the rankings, your password (only as a hash)
          and your games. Without one, your games are kept under a guest cookie, and deleted after 30 days
          without a game.
        </p>
        <p i18n="@@privacy.browser">
          Cookies: <code>rt</code> keeps you signed in, <code>gid</code> remembers a guest. Your browser
          also keeps your settings (language, theme, sounds) and your answer about ad cookies. None of this
          is shared with anyone.
        </p>
      </section>

      <section>
        <h2 i18n="@@privacy.adsTitle">Ads</h2>
        <p i18n="@@privacy.ads">
          WGames may show a few small ads, never during a game. The ad network only uses cookies to choose
          them if you accept; otherwise ads only depend on the page. You can change your answer in the
          settings at any time, and anyone with an account can turn ads off there, for free.
        </p>
      </section>

      <section>
        <h2 i18n="@@privacy.rightsTitle">Your data, your call</h2>
        <p i18n="@@privacy.rights">
          You can change your email and name, or delete your account and every game with it, from
          <a routerLink="/profile">your profile</a>.
        </p>
      </section>
    </main>
  `,
  styles: `
    .page {
      display: grid;
      gap: var(--space-6);
      max-inline-size: 40rem;
      margin-inline: auto;
      padding: var(--space-8) var(--page-gutter) var(--space-12);
    }

    section {
      display: grid;
      gap: var(--space-3);
    }

    h2 {
      font-size: var(--text-lg);
    }

    p {
      margin: 0;
      color: var(--color-text-muted);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PrivacyPage {}
