import { ChangeDetectionStrategy, Component } from '@angular/core';

type Credit = {
  name: string;
  url: string;
  authors: string;
  use: string;
  license: string;
  licenseUrl: string;
};

@Component({
  selector: 'wg-credits-page',
  template: `
    <main class="page">
      <h1 i18n="@@credits.title">Credits</h1>
      <p i18n="@@credits.intro">WGames is built on the work of others. Thank you to them.</p>

      <ul>
        @for (credit of credits; track credit.name) {
          <li>
            <h2>
              <a [href]="credit.url">{{ credit.name }}</a>
            </h2>
            <p>{{ credit.authors }}. {{ credit.use }}</p>
            <p i18n="@@credits.license">
              License: <a [href]="credit.licenseUrl">{{ credit.license }}</a>
            </p>
          </li>
        }
      </ul>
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

    ul {
      display: grid;
      gap: var(--space-6);
      margin: 0;
      padding: 0;
      list-style: none;
    }

    h2 {
      font-size: var(--text-lg);
    }

    li p {
      margin-block-start: var(--space-1);
      color: var(--color-text-muted);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CreditsPage {
  protected readonly credits: Credit[] = [
    {
      name: 'Lexique 3.83',
      url: 'http://www.lexique.org/',
      authors: $localize`:@@credits.lexiqueAuthors:Boris New and Christophe Pallier`,
      use: $localize`:@@credits.lexiqueUse:Word frequencies used to pick the French words to find.`,
      license: 'CC BY-SA 4.0',
      licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    },
    {
      name: 'Wiktionary',
      url: 'https://wiktionary.org/',
      authors: $localize`:@@credits.wiktionaryAuthors:The Wiktionary contributors, extracted by Wiktextract (kaikki.org)`,
      use: $localize`:@@credits.wiktionaryUse:The definitions shown after a game.`,
      license: 'CC BY-SA 4.0',
      licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    },
    {
      name: 'Grammalecte lexicon 7.7',
      url: 'https://grammalecte.net/',
      authors: $localize`:@@credits.grammalecteAuthors:Olivier R. and the Dicollecte contributors`,
      use: $localize`:@@credits.grammalecteUse:The French words accepted as guesses.`,
      license: 'Mozilla Public License 2.0',
      licenseUrl: 'https://www.mozilla.org/MPL/2.0/',
    },
    {
      name: 'SCOWL 2020.12.07',
      url: 'http://wordlist.aspell.net/',
      authors: 'Copyright 2000-2018 by Kevin Atkinson',
      use: $localize`:@@credits.scowlUse:The English words, to find and accepted as guesses.`,
      license: 'SCOWL license',
      licenseUrl: 'http://wordlist.aspell.net/scowl-readme/',
    },
    {
      name: 'Atkinson Hyperlegible Next',
      url: 'https://www.brailleinstitute.org/freefont/',
      authors: 'Braille Institute of America',
      use: $localize`:@@credits.fontUse:The typeface of the whole site.`,
      license: 'SIL Open Font License 1.1',
      licenseUrl: 'https://openfontlicense.org/',
    },
  ];
}
