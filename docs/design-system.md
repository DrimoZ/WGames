# Design system

The front borrows from the French school notebook: Seyès ruling, blue ink, red pen corrections. A correct letter is filled with ink, a letter in the wrong spot is circled, a letter not in the word is struck through. Each state has its own shape, so color never carries the meaning alone.

The `/design` page of the front shows everything below in context, with the themes and high contrast.

## Where things live

| File | Content |
| --- | --- |
| `wgames-web/src/styles/tokens.scss` | Every value: colors, type, spacing, sizes, durations |
| `wgames-web/src/styles/base.scss` | Reset, base typography, focus, `.ruled`, `.board-area`, reduced motion |
| `wgames-web/src/app/ui/` | Base components: `Tile`, `Key`, `Button`, `Notice` |
| `wgames-web/src/app/core/theme.service.ts` | Light, dark or system theme, high contrast |

## Rules

- Components only use role tokens (`--color-*`, `--state-*`, `--tile-*`, `--key-*`), never a primitive (`--ink-700`) or a raw value.
- To change a color everywhere, change its role token in `tokens.scss`. Both themes are written with `light-dark()`, one line per token.
- Blue means "correct". Actions use the dark ink (`--color-action`) so that meaning stays clear.
- One primary button per screen.
- Copy is short, friendly, and says what to do next. Source strings are English; translations come with i18n.
- Animations answer a player action. `prefers-reduced-motion` turns them off.
- Every contrast meets WCAG AA: 4.5:1 for text, 3:1 for the large board letters and state marks.

## Components

```html
<wg-tile letter="r" state="correct" [revealOrder]="0" />

<button wgKey letter="a" state="present">a</button>
<button wgKey [wide]="true">Enter</button>

<button wgButton variant="primary">Share my result</button>

<wg-notice tone="error">This word is not in our word list</wg-notice>
```

Tile size adapts to the available space: the board's parent needs the `.board-area` class and the board sets `--cols` and `--rows`.

## Typography

Atkinson Hyperlegible Next (OFL license), self-hosted through Fontsource. It was designed for low-vision readers: I, l and 1, or O and 0, never look alike. Numbers that change (countdown, stats) use the `.numbers` class for fixed-width digits.
