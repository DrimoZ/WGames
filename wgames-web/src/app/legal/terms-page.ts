import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { SITE_INFO } from './site-info';

/** Conditions générales d'utilisation: what the site offers, the rules for names and play, and who decides. */
@Component({
  selector: 'wg-terms-page',
  imports: [RouterLink],
  template: `
    <main class="page">
      <h1 i18n="@@terms.title">Terms of use</h1>
      <p class="updated" i18n="@@terms.updated">Last updated: {{ site.updated }}</p>

      <section>
        <h2 i18n="@@terms.serviceTitle">The service</h2>
        <p i18n="@@terms.service">
          WGames offers free word games: a word of the day, past words and practice games. Playing
          does not need an account. Using the site means accepting these terms.
        </p>
      </section>

      <section>
        <h2 i18n="@@terms.accountTitle">Your account</h2>
        <ul>
          <li i18n="@@terms.account1">
            An account keeps your games, streaks and rankings on every device. It is free and
            optional.
          </li>
          <li i18n="@@terms.account2">
            Use an email address that is yours, and keep your password to yourself. One account per
            person.
          </li>
          <li i18n="@@terms.account3">
            You can delete your account from your profile at any time: your games are deleted with
            it.
          </li>
          <li i18n="@@terms.account4">
            An account with no sign-in and no game for 2 years is deleted, with its games.
          </li>
        </ul>
      </section>

      <section>
        <h2 i18n="@@terms.nameTitle">Your name in the rankings</h2>
        <p i18n="@@terms.name">
          The name you choose is shown to everyone in the rankings. It must not insult, harass or
          threaten anyone, be hateful, sexual or misleading, pretend to be someone else, or contain
          someone's personal details. A name that breaks these rules can be changed and, if it
          happens again, the account deleted. To report a name, write to the address in the legal
          notice.
        </p>
      </section>

      <section>
        <h2 i18n="@@terms.playTitle">Fair play</h2>
        <p i18n="@@terms.play">
          No bots, scripts or automated play, and no use of a bug to climb the rankings. The site
          limits how many requests a device can make. A result obtained that way can be removed.
        </p>
      </section>

      <section>
        <h2 i18n="@@terms.adsTitle">Ads</h2>
        <p i18n="@@terms.ads">
          The site may show a few ads, never during a game and never personalised. Anyone with an
          account can turn them off for free in the settings.
        </p>
      </section>

      <section>
        <h2 i18n="@@terms.liabilityTitle">Availability</h2>
        <p i18n="@@terms.liability">
          The site is offered as it is, without a guarantee that it is always available. Games,
          rules or features can change or stop. After a bug, streaks or rankings may be corrected.
        </p>
      </section>

      <section>
        <h2 i18n="@@terms.contentTitle">Content</h2>
        <p i18n="@@terms.content">
          The word lists come from free sources, listed with their licences in the
          <a routerLink="/credits">credits</a>. Your data is handled as described in the
          <a routerLink="/privacy">privacy policy</a>.
        </p>
      </section>

      <section>
        <h2 i18n="@@terms.lawTitle">Applicable law</h2>
        <p i18n="@@terms.law">
          These terms follow French law. Before any dispute, write to us at the address given in the
          <a routerLink="/legal">legal notice</a>, to find a solution together.
        </p>
      </section>
    </main>
  `,
  styleUrl: './legal-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TermsPage {
  protected readonly site = SITE_INFO;
}
