# French word lists

One word per line, uppercase, accents removed, 5 or 7 letters.

| File | Content | Source | License |
| --- | --- | --- | --- |
| `allowed.txt` | Every word accepted as a guess | [Grammalecte lexicon](https://grammalecte.net/) 7.7, Olivier R. and Dicollecte contributors | [MPL 2.0](https://www.mozilla.org/MPL/2.0/) |
| `answers.txt` | Words that can be the word to find | [Lexique 3.83](http://www.lexique.org/), Boris New and Christophe Pallier | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) |
| `excluded-answers.txt` | Words kept out of the answers by hand | WGames | MIT |

`answers.txt` is a derived work of Lexique and is shared under the same CC BY-SA 4.0 license.

## Rebuilding

Download `Lexique383.tsv` and `lexique-grammalecte-fr-v7.7.zip`, unzip the latter, then from `wgames-api/`:

```bash
npm run words:build:fr -- path/to/Lexique383.tsv path/to/lexique-grammalecte-fr-v7.7.txt
npm run words:import
```

An answer is a lemma (singular noun or adjective, infinitive verb, adverb) seen at least 3 times per million words on average across films and books, and at least once per million in books. It must also be in the Grammalecte lexicon without a familiar, slang, dated, rare or regional note.
