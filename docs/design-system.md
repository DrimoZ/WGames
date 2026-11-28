# Design system

Le front s'inspire du cahier d'écolier : réglure Seyès, encre bleue, correction au stylo rouge. Une lettre bien placée est remplie à l'encre, une lettre mal placée est entourée, une lettre absente est barrée. Chaque état a donc sa forme, et la couleur n'est jamais seule à porter l'information.

La page `/design` du front montre tout ce qui suit en situation, avec les thèmes et le contraste élevé.

## Où sont les choses

| Fichier | Contenu |
| --- | --- |
| `wgames-web/src/styles/tokens.scss` | Toutes les valeurs : couleurs, typo, espacements, tailles, durées |
| `wgames-web/src/styles/base.scss` | Reset, typographie de base, focus, `.ruled`, `.board-area`, mouvement réduit |
| `wgames-web/src/app/ui/` | Composants de base : `Tile`, `Key`, `Button`, `Notice` |
| `wgames-web/src/app/core/theme.service.ts` | Thème clair, sombre ou système, contraste élevé |

## Règles

- Un composant n'utilise que les tokens de rôle (`--color-*`, `--state-*`, `--tile-*`, `--key-*`), jamais une primitive (`--ink-700`) ni une valeur en dur.
- Pour changer une couleur partout, on change le token de rôle dans `tokens.scss`. Les deux thèmes sont écrits avec `light-dark()`, une seule ligne par token.
- Le bleu veut dire « bien placée ». Les actions utilisent l'encre foncée (`--color-action`) pour ne pas brouiller ce sens.
- Un seul bouton principal par écran.
- Les textes sont au tutoiement, courts, et disent quoi faire ensuite.
- Les animations répondent à une action du joueur. `prefers-reduced-motion` les coupe.
- Tout contraste respecte WCAG AA : 4,5:1 pour le texte, 3:1 pour les grandes lettres de la grille et les marques d'état.

## Composants

```html
<wg-tile letter="r" state="correct" [revealOrder]="0" />

<button wgKey letter="a" state="present">a</button>
<button wgKey [wide]="true">Entrée</button>

<button wgButton variant="primary">Partager mon résultat</button>

<wg-notice tone="error">Ce mot n'est pas dans notre dictionnaire</wg-notice>
```

La taille des cases s'adapte à la place disponible : le parent de la grille doit porter la classe `.board-area` et la grille définir `--cols` et `--rows`.

## Typographie

Atkinson Hyperlegible Next (licence OFL), auto-hébergée via Fontsource. Elle a été dessinée pour les personnes malvoyantes : I, l et 1, ou O et 0, ne se confondent pas. Les chiffres qui changent (compte à rebours, stats) utilisent la classe `.numbers` pour des chiffres de largeur fixe.
