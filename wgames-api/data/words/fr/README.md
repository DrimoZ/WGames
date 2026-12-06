# French word lists

One word per line, uppercase, accents removed, 5 or 7 letters.

| File | Content | Source | License |
| --- | --- | --- | --- |
| `allowed.txt` | Words accepted as a guess, from Grammalecte | [Grammalecte lexicon](https://grammalecte.net/) 7.7, Olivier R. and Dicollecte contributors | [MPL 2.0](https://www.mozilla.org/MPL/2.0/) |
| `allowed-morphalou.txt` | Words accepted as a guess that only Morphalou has | [Morphalou 3.1](https://www.ortolang.fr/market/lexicons/morphalou), ATILF (CNRS and Université de Lorraine) | [LGPL-LR](LICENSE-LGPLLR.txt) |
| `allowed-lexique.txt` | Words accepted as a guess that only Lexique has, among the forms seen in books | [Lexique 3.83](http://www.lexique.org/), Boris New and Christophe Pallier | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) |
| `answers.txt` | Words that can be the word to find | [Lexique 3.83](http://www.lexique.org/), Boris New and Christophe Pallier | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) |
| `definitions.tsv` | A short definition of every answer, `WORD<TAB>text` | [French Wiktionary](https://fr.wiktionary.org/) through [Wiktextract](https://kaikki.org/), the contributors | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) |
| `excluded-answers.txt` | Words kept out of the answers by hand | WGames | MIT |

The three sources have licenses that do not mix, so each file holds the words of one source only, under that source's license; the import merges them. `answers.txt` and `allowed-lexique.txt` are derived works of Lexique, shared under CC BY-SA 4.0. `allowed-morphalou.txt` is a derived work of Morphalou 3.1 (2016), shared under the LGPL-LR whose text is in `LICENSE-LGPLLR.txt`: WGames kept the 5 and 7 letter forms written in plain lowercase letters, removed accents and uppercased them, on 2026-11-29.

## Alveo

Words of 4 to 20 letters, without S and with seven different letters at most: the only ones a grid can hold.

| File | Content | Source | License |
| --- | --- | --- | --- |
| `alveo-allowed.txt` | Words accepted | Grammalecte | MPL 2.0 |
| `alveo-common.txt` | Words that count towards the goal of a grid: seen at least once per million in books, verbs in the infinitive only | Lexique 3.83 | CC BY-SA 4.0 |
| `alveo-excluded.txt` | Crude words never counted, on top of `excluded-answers.txt` | WGames | MIT |

Rebuilt for both languages at once, from `wgames-api/`: `npm run words:build:alveo -- <grammalecte.txt> <Lexique383.tsv> <scowl/final>`.

## Rebuilding

Download `Lexique383.tsv`, `lexique-grammalecte-fr-v7.7.zip` and `Morphalou3.1_formatCSV_toutEnUn.zip`, unzip the last two, then from `wgames-api/`:

```bash
npm run words:build:fr -- path/to/Lexique383.tsv path/to/lexique-grammalecte-fr-v7.7.txt path/to/Morphalou3.1_CSV.csv
npm run words:import
```

An answer is a lemma (singular noun or adjective, infinitive verb, adverb) seen at least 3 times per million words on average across films and books, and at least once per million in books. It must also be in the Grammalecte lexicon without a familiar, slang, dated, rare or regional note.
