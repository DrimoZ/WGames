import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { SITE_INFO } from '../legal/site-info';

/**
 * Politique de confidentialité, with every item GDPR art. 13 asks for. Kept in step with what the API
 * stores, the cookies it sets and the browser storage keys.
 */
@Component({
  selector: 'wg-privacy-page',
  imports: [RouterLink],
  template: `
    <main class="page">
      <h1 i18n="@@privacy.title">Privacy</h1>
      <p class="updated" i18n="@@privacy.updated">Last updated: {{ site.updated }}</p>
      <p class="lead" i18n="@@privacy.lead">
        WGames keeps as little as it can: what the games need, nothing sold, nothing shared for
        advertising.
      </p>

      <section>
        <h2 i18n="@@privacy.controllerTitle">Who is responsible</h2>
        <p i18n="@@privacy.controller">
          The publisher of WGames, a private individual (see the
          <a routerLink="/legal">legal notice</a>), decides how your data is used.
        </p>
        @if (site.contactEmail; as email) {
          <p i18n="@@privacy.contact">
            To exercise your rights or ask a question:
            <a [href]="'mailto:' + email">{{ email }}</a>.
          </p>
        } @else {
          <p class="missing" i18n="@@privacy.contactMissing">
            A contact address is given when the site goes live.
          </p>
        }
      </section>

      <section>
        <h2 i18n="@@privacy.whatTitle">What we keep, why, and on what basis</h2>
        <dl>
          <dt i18n="@@privacy.accountTerm">Your account</dt>
          <dd i18n="@@privacy.accountDef">
            Email, the name shown in the rankings, your password (only as a scrypt hash, never
            readable) and whether you turned ads off. Needed to sign in and keep your games on every
            device: the terms of use you accept (contract). Email and password are required to
            create an account; the name is public in the rankings. Your email only receives what the
            account needs: a link to confirm it, and a link to choose a new password when you ask
            for one. Never newsletters or ads.
          </dd>
          <dt i18n="@@privacy.gamesTerm">Your games</dt>
          <dd i18n="@@privacy.gamesDef">
            The words you tried, the result, the day and the time taken. Used for your stats,
            streaks and the rankings (contract). Without an account, they are kept under a guest
            cookie.
          </dd>
          <dt i18n="@@privacy.securityTerm">Security</dt>
          <dd i18n="@@privacy.securityDef">
            Your IP address is used, in memory only, to limit how many requests a device can make.
            It is not stored by WGames. Failed sign-ins are counted per account, in memory too. The
            host may keep technical access logs. Based on our legitimate interest in protecting the
            site and your account.
          </dd>
          <dt i18n="@@privacy.adsTerm">Ads</dt>
          <dd i18n="@@privacy.adsDef">
            When ads are on, they are never personalised: they only depend on the page. If you
            accept ad cookies, the ad network (Google AdSense) may use cookies to limit how often an
            ad is shown and to fight fraud (your consent, which you can withdraw in the settings).
            If you refuse, no ad cookie is used.
          </dd>
        </dl>
      </section>

      <section>
        <h2 i18n="@@privacy.cookiesTitle">Cookies and browser storage</h2>
        <ul>
          <li i18n="@@privacy.cookieRt">
            <code>rt</code>: keeps you signed in, 30 days, renewed while you play. Needed for the
            service.
          </li>
          <li i18n="@@privacy.cookieGid">
            <code>gid</code>: remembers a guest's games, 7 days, renewed while you play. Needed for
            the service.
          </li>
          <li i18n="@@privacy.storage">
            In your browser only: language, theme, sounds, contrast, whether you saw the rules and
            the welcome, whether this browser is signed in, and your answer about ad cookies. Never
            sent to anyone.
          </li>
          <li i18n="@@privacy.cookieAds">
            Ad network cookies: only after you accept, and only when ads are on.
          </li>
        </ul>
      </section>

      <section>
        <h2 i18n="@@privacy.whoTitle">Who sees it</h2>
        <p i18n="@@privacy.who">
          Nobody buys your data. The host stores it on our behalf, and an email provider sends the
          account emails. Your name and scores are public in the rankings. When ads are on, Google
          receives what any ad request carries (page, browser, IP address) and may process it
          outside the European Union, under the EU–US Data Privacy Framework.
        </p>
      </section>

      <section>
        <h2 i18n="@@privacy.howLongTitle">How long</h2>
        <ul>
          <li i18n="@@privacy.keepAccount">
            Account and games: until you delete the account, or after 2 years with no sign-in and no
            game.
          </li>
          <li i18n="@@privacy.keepGuest">Guest games: deleted 30 days after the last game.</li>
          <li i18n="@@privacy.keepLinks">
            Links sent by email: valid 1 hour (new password) or 24 hours (confirming the email),
            deleted once used or expired.
          </li>
          <li i18n="@@privacy.keepConsent">
            Your answer about ad cookies: 6 months, then you are asked again.
          </li>
          <li i18n="@@privacy.keepLogs">Technical logs at the host: one year at most.</li>
        </ul>
      </section>

      <section>
        <h2 i18n="@@privacy.rightsTitle">Your rights</h2>
        <ul>
          <li i18n="@@privacy.rightAccess">
            See and take your data: download it from <a routerLink="/profile">your profile</a>.
          </li>
          <li i18n="@@privacy.rightFix">
            Correct it: change your email or name from your profile.
          </li>
          <li i18n="@@privacy.rightErase">
            Erase it: delete your account from your profile, every game goes with it.
          </li>
          <li i18n="@@privacy.rightConsent">
            Withdraw your consent to ad cookies in the settings, at any time.
          </li>
          <li i18n="@@privacy.rightOther">
            Object to a use or ask to limit it: write to the contact address. We answer within a
            month.
          </li>
          <li i18n="@@privacy.rightCnil">
            If you think your rights are not respected, you can complain to the CNIL:
            <a href="https://www.cnil.fr/fr/plaintes">cnil.fr</a>.
          </li>
        </ul>
      </section>

      <section>
        <h2 i18n="@@privacy.minorsTitle">Children</h2>
        <p i18n="@@privacy.minors">
          Anyone can play. If you are under 15, ask a parent before accepting ad cookies: in France,
          consent below that age has to be given with a parent.
        </p>
      </section>

      <section>
        <h2 i18n="@@privacy.safeTitle">Security</h2>
        <p i18n="@@privacy.safe">
          Connections are encrypted, passwords are hashed, sign-in attempts are limited and an
          account is locked for a while after repeated failures. If a breach put your data at risk,
          the CNIL would be told within 72 hours, and you too if the risk is high.
        </p>
      </section>
    </main>
  `,
  styleUrl: '../legal/legal-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PrivacyPage {
  protected readonly site = SITE_INFO;
}
