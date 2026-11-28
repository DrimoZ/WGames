# WGames Web

Angular front of WGames.

```bash
npm run start   # http://localhost:4200
npm run build
npm run test
```

The API URL is set in `src/environments/`.

## Languages

The game is played in French or English, and the words and the keyboard (AZERTY or QWERTY) follow the language of the page. The language comes from `?lang=`, then the player's saved choice, then the browser, then English. Changing it reloads the page.

Strings are written in English in the code, with a stable id: `i18n="@@game.loading"` in templates, `` $localize`:@@error.network:...` `` in TypeScript. Keep `$localize` inside functions or class fields, never in a module-level constant: those run before the translations are loaded.

After adding or changing a string:

```bash
npm run i18n:extract   # updates src/locale/messages.json
```

then add its French text in `public/i18n/fr.json`. A test fails while a message has no translation or loses a placeholder.
