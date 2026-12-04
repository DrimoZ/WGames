import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { SITE_INFO, SOURCE_URL } from './site-info';

/** Mentions légales: LCEN art. 1-1. A private individual publishing non-professionally names the host only. */
@Component({
  selector: 'wg-legal-notice-page',
  imports: [RouterLink],
  template: `
    <main class="page">
      <h1 i18n="@@legal.title">Legal notice</h1>

      <section>
        <h2 i18n="@@legal.publisherTitle">Publisher</h2>
        <p i18n="@@legal.publisher">
          WGames is published by a private individual, on a non-professional basis. As French law
          allows (article 1-1 II of the law of 21 June 2004 on confidence in the digital economy),
          the publisher's identity has been given to the host, who keeps it confidential except for
          the courts.
        </p>
      </section>

      <section>
        <h2 i18n="@@legal.hostTitle">Host</h2>
        @if (site.host; as host) {
          <p>{{ host.name }}<br />{{ host.address }}</p>
        } @else {
          <p class="missing" i18n="@@legal.hostMissing">Named when the site goes live.</p>
        }
      </section>

      <section>
        <h2 i18n="@@legal.contactTitle">Contact</h2>
        @if (site.contactEmail; as email) {
          <p i18n="@@legal.contact">
            For any question, a request about your data or a report of content:
            <a [href]="'mailto:' + email">{{ email }}</a>.
          </p>
        } @else {
          <p class="missing" i18n="@@legal.contactMissing">
            An address is given when the site goes live.
          </p>
        }
      </section>

      <section>
        <h2 i18n="@@legal.moreTitle">See also</h2>
        <ul>
          <li><a routerLink="/terms" i18n="@@legal.terms">Terms of use</a></li>
          <li><a routerLink="/privacy" i18n="@@legal.privacy">Privacy policy</a></li>
          <li><a routerLink="/credits" i18n="@@legal.credits">Credits: word lists and fonts</a></li>
          <li><a [href]="sourceUrl" i18n="@@legal.source">Source code</a></li>
        </ul>
      </section>
    </main>
  `,
  styleUrl: './legal-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LegalNoticePage {
  protected readonly site = SITE_INFO;
  protected readonly sourceUrl = SOURCE_URL;
}
