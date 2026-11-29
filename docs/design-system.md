# Design system

Two themes, one idea each. Light is a sheet of paper: black ink, a highlighter for a letter in the right spot, a red pen circle for a letter in the wrong spot. Dark is a slate: chalk text, mustard for the right spot, a coral circle for the wrong spot. A letter not in the word is struck through in both. There is no blue and no purple anywhere. Each state has its own shape, so color never carries the meaning alone.

The `/design` page of the front shows everything below in context, with the themes and high contrast.

## Where things live

| File | Content |
| --- | --- |
| `wgames-web/src/styles/tokens.scss` | Every value: colors, type, spacing, sizes, durations |
| `wgames-web/src/styles/base.scss` | Reset, base typography, focus, `.ruled`, reduced motion |
| `wgames-web/src/app/ui/` | Components: `Tile`, `Key`, `Board`, `Keyboard`, `Button`, `Notice`, `Circled`, `Skeleton` |
| `wgames-web/src/app/core/theme.service.ts` | Light, dark or system theme, high contrast |

## Rules

- Components only use role tokens (`--color-*`, `--state-*`, `--tile-*`, `--key-*`), never a primitive (`--mustard`) or a raw value.
- To change a color everywhere, change its role token in `tokens.scss`. Both themes are written with `light-dark()`, one line per token.
- Yellow (highlighter or mustard) means "correct". Actions use plain ink or chalk (`--color-action`) so that meaning stays clear.
- One primary button per screen.
- Copy is short, friendly, and says what to do next. Source strings are English and translated, see `wgames-web/README.md`.
- Animations answer a player action. `prefers-reduced-motion` turns them off.
- Every contrast meets WCAG AA: 4.5:1 for text, 3:1 for the large board letters and state marks.

## Components

```html
<wg-board [rows]="rows" [cols]="5" [shakeRow]="refusedRow" />
<wg-keyboard [states]="keyStates" (pressed)="press($event)" />

<wg-tile letter="r" state="correct" [revealOrder]="0" />
<button wgKey letter="a" state="present">a</button>

<button wgButton variant="primary">Share my result</button>

<wg-notice tone="error">This word is not in our word list</wg-notice>
```

`wg-board` sizes its tiles to fit its own width and the screen height, for any number of letters and rows. A page with more than the keyboard under the board can give it `--board-reserved-height` (290px by default). Outside a board, a tile is `--tile-size` (52px).

```html
<wg-circled>12</wg-circled>      <!-- a number worth looking at, circled with the red pen -->
<wg-skeleton [count]="4" />       <!-- grey bars while something loads, announced as "Loading…" -->
```

## Page patterns

The pages share a few shapes, so a player learns them once:

- **Cards** (`.card`) hold one thing each: a daily game, the streak, a calendar, the account settings. On desktop the page puts its main content on the left and a rail of cards on the right; on phones they stack.
- **Calendars** (profile, archive) are one tile per day, marked like the game: filled when the word was found, struck through when not, dashed when not played or started, today outlined or circled.
- **Pickers**: periods are pill tabs, a game or a length is a segmented control underlined with the highlighter, the language is a plain select. The pressed one says so with `aria-pressed`.
- **Rankings** stand on a podium (second, first, third), then a list; the player's own line stays visible apart and says "(you)".
- **Empty states** invite to act ("The first place is free", a button to play) instead of a grey line.
- **Loading** is always `wg-skeleton`, errors always `wg-notice tone="error"`.
- Guests see the same pages, empty, with what an account would keep.

## Typography

Atkinson Hyperlegible Next (OFL license), self-hosted through Fontsource. It was designed for low-vision readers: I, l and 1, or O and 0, never look alike. Numbers that change (countdown, stats) use the `.numbers` class for fixed-width digits.

Titles, tile letters and big numbers use Archivo (OFL license, self-hosted through Fontsource) at its widest and blackest: `font-stretch: 125%; font-weight: 900`, the `.display` class. Body text stays in Atkinson.

## The marks as a language

The three marks of the game are reused across the interface, so a mark always means the same thing:

- the highlighter (`.swipe`) underlines a result worth reading, such as "Found in 3";
- the red pen circle (`<wg-circled>`) goes around the streak number;
- the strike stays for what does not count.

Buttons stand on an edge like the keys (`--button-depth`), and main actions stay ink or chalk: the highlighter only ever means "right place".

## Motion and sound

Tiles turn over one after the other, the winning row hops once, the result rises on phones. Sounds are synthesized, off until the player turns them on, and phones vibrate lightly on a refused guess or a win. Everything stops when the system asks for reduced motion.
