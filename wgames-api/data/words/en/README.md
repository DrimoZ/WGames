# English word lists

One word per line, uppercase, 5 or 7 letters.

| File | Content |
| --- | --- |
| `allowed.txt` | Every word accepted as a guess: SCOWL levels 10 to 80, in every spelling (American, British, Canadian, Australian and their variants) |
| `answers.txt` | Words that can be the word to find: levels 10 to 35, American and common spellings, without plurals, verb forms, comparatives and superlatives of a word already listed |
| `definitions.tsv` | A short definition of every answer, `WORD<TAB>text`, from the English Wiktionary through Wiktextract (CC BY-SA 4.0), rebuilt with `npm run words:build:definitions -- <Lexique383.tsv>` |
| `excluded-answers.txt` | Words kept out of the answers by hand (MIT, WGames) |

## Alveo

`alveo-allowed.txt` (SCOWL levels 10 to 70) and `alveo-common.txt` (levels 10 to 35, American and common spellings) hold the words of 4 to 20 letters without S and with seven different letters at most. `alveo-excluded.txt` keeps crude words out of the common ones. Rebuilt with `npm run words:build:alveo`, see the French README.

## Source and license

Both lists are derived from [SCOWL](http://wordlist.aspell.net/) 2020.12.07 (Spell Checker Oriented Word Lists), whose license asks for this notice:

> Copyright 2000-2018 by Kevin Atkinson
>
> Permission to use, copy, modify, distribute and sell these word lists, the associated scripts, the output created from the scripts, and its documentation for any purpose is hereby granted without fee, provided that the above copyright notice appears in all copies and that both that copyright notice and this permission notice appear in supporting documentation. Kevin Atkinson makes no representations about the suitability of this array for any purpose. It is provided "as is" without express or implied warranty.

## Rebuilding

Download and unpack `scowl-2020.12.07.tar.gz`, then from `wgames-api/`:

```bash
npm run words:build:en -- path/to/scowl-2020.12.07/final
npm run words:import
```

Inflected forms are spotted with suffix rules, so a few real words go with them (CONTEST, EARNEST). What the rules miss, comparatives in "-er" and irregular forms, is listed in `excluded-answers.txt` after a reading of the answers.
