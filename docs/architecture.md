# Architecture

WGames is a platform for short daily games. Lexiq, a word guessing game, is the first one. The API holds all the game logic and the answers; the front only shows what the API sends back and never knows the word to find while a game is on.

## Repository

npm workspaces, one repository:

| Folder | Role |
| --- | --- |
| `wgames-api` | REST API: Node.js, Express 4, TypeScript run with `tsx`, PostgreSQL |
| `wgames-shared` | Types and DTOs used by both sides, imported as `@wgames/shared` |
| `wgames-web` | Angular 21 front |
| `docs` | Vision, architecture, API reference, design system |
| `postman` | Postman collection |
| `.github/workflows` | CI, see the README |

## API

### Stack

| Need | Choice |
| --- | --- |
| HTTP | Express 4, `helmet`, `cors`, `cookie-parser` |
| Database | PostgreSQL 16 with `pg`, plain SQL in repositories |
| Migrations | `node-pg-migrate`, run at startup and by the word scripts |
| Tokens | `jose` (JWT HS256) |
| Passwords | `scrypt` from `node:crypto` |
| Rate limiting | `express-rate-limit`, in memory, per client IP |
| Tests | `node:test` through `tsx --test`: unit tests next to the code, end-to-end tests in `test/` |

### Folders

```
wgames-api/
├── index.ts                 start-up: config, database, migrations, HTTP server, background tasks
├── src/
│   ├── api/                 Express app, middleware (security, auth, player), routes, response helpers
│   ├── features/
│   │   ├── game/            games, sessions, stats; one folder per engine (lexiq/)
│   │   └── user/            users, auth (tokens, refresh tokens, guests)
│   └── system/              config, database, migrations, logger, heartbeat (scheduled tasks)
├── scripts/                 word list build and import, daily word scheduling
├── data/words/{fr,en}/      word lists, built from the sources named in the credits
└── test/                    end-to-end tests against a running API
```

Each class is created once and exported as an instance (`gameRepository`, `authService`...). A feature has a controller (HTTP in and out), a service (rules) and a repository (SQL).

### A request

`requestId` → `helmet` → `cors` → rate limits → JSON body → cookies → route → error handler.

Every response has the same envelope:

```json
{ "status": "success", "data": { }, "errors": [], "meta": { "timestamp": "...", "requestId": "...", "version": "...", "uptimeSeconds": 0 } }
```

On failure `data` is `null` and `errors` holds `{ code, message, details? }` items. The codes are listed in [api.md](api.md).

### Players

- **Guest.** Starting a game without being signed in creates a `GUEST` user. Its access token (7 days, renewed on each visit) is stored in the `HttpOnly` cookie `gid`. Only that route creates guests.
- **Account.** Register or log in to get an access token (15 minutes, sent as `Authorization: Bearer`) and a refresh token (30 days) in the `HttpOnly` cookie `rt`, scoped to `/api/v1/auth`. A guest who registers keeps the same user, so their games stay theirs.
- **Refresh.** Each refresh rotates the token within a family. A revoked token used again revokes the whole family, since it was probably stolen. Within 10 seconds of a rotation it is only refused: two tabs share the cookie.
- `resolvePlayer` reads the Bearer token first, then the guest cookie.

### Games

A row in `games` has a slug (`lexiq-daily-5`), an engine (`lexiq`) and a JSON config (word length, attempts, mode). The controller picks the engine service from a registry.

`BaseGameService` runs the session lifecycle for every engine: resume or start, ownership checks, give up. An engine provides three things:

- `_createState`: the initial state, for example the word to find;
- `_executeAction`: apply a move and save it;
- `_buildSessionDto`: what the player may see.

Rules that matter:

- **State.** A session keeps its game state in a `jsonb` column. A move is saved only if the state is still the one it was read with, so two tabs cannot both play the same row.
- **Daily.** A daily game is played once per day and per language, the day rolls over at midnight Paris time. Words of the day live in `daily_words`, scheduled 30 days ahead at start-up and every 24 hours.
- **Language.** French and English are separate games: their own words, their own word of the day, their own stats.
- **Stats.** Computed from the finished sessions when asked, there is no stats table to keep in sync.

### Database

| Table | Holds |
| --- | --- |
| `users` | guests and accounts, role `GUEST`, `USER` or `ADMIN`, password hash, `tokens_valid_after` |
| `refresh_tokens` | hashed refresh tokens, family, expiry, revocation date |
| `games` | the playable games and their config |
| `game_sessions` | one row per game played: player, language, Paris date for daily games, status, score, state |
| `words` | dictionary per language and length; `is_playable` marks the words that can be an answer |
| `daily_words` | the word of each day, per language and length, with its grid number |

Migrations are in `src/system/database/migrations`, numbered. Reference data (the games) is seeded by migrations so it is always there.

## Front

Angular 21: standalone components, signals, zoneless change detection, `OnPush` everywhere.

```
wgames-web/src/app/
├── core/       API helpers and errors, auth (session and interceptor), language, theme
├── game/       game page, game API client, stats, settings dialog, view helpers
├── account/    sign in and create account pages
├── ui/         design system components: board, tile, keyboard, key, button, notice
├── design/     living design system page
└── credits/    word list credits
```

- **Languages.** Source strings are English. `main.ts` loads `public/i18n/<lang>.json` before the first render, so one build serves every language. The language also picks the words and the keyboard layout.
- **Session.** The access token stays in memory. At start-up a browser that signed in before gets a new one from the refresh cookie before the first game request. An interceptor sends it and refreshes it once when it expires.
- **Design.** Tokens and rules are in [design-system.md](design-system.md).

## Security

Reviewed in #58. What protects what:

| Area | Measure |
| --- | --- |
| Passwords | scrypt N=2^14, r=8, p=5 (OWASP's level for 16 MiB), parameters stored in each hash so they can be raised later. Unknown emails still pay for a hash. |
| Access tokens | HS256, 15 minutes, checked against the database on every request (role and `tokens_valid_after`), so a password change, a logout everywhere or a guest becoming an account cuts the old ones. |
| Refresh tokens | 48 random bytes, only their hash stored, rotated on each use, theft detection by family, `HttpOnly`, `Secure`, `SameSite=Strict` cookie scoped to `/api/v1/auth`. |
| Account changes | Email, password and deletion ask for the current password. |
| Brute force | 10 logins or sign ups a minute per IP, stricter than the other limits. |
| SQL | Parameterized queries only. |
| Shared pages | Input reduced to digits by a strict pattern, everything escaped; the public API address comes from `API_URL`, not from the request's `Host`. |
| Errors | 500s say nothing about the cause; details only go to the logs. |

Known limits, accepted for now:

- The refresh token hash uses a fixed HMAC key. Harmless: the tokens themselves are random and long, the hash only avoids storing them as is.
- The filter on display names only knows a short list of whole words: an administrator renames what slips through (`PATCH /users/:id`).
- Rate limits live in memory, per API instance. Several instances would need a shared store.
- The ranking can be cheated: learn the word in a private window, on another device or with a second account, then play it with your own. Signing in on a browser where you played as a guest does not allow a replay, the guest's game becomes the account's. Marking browsers would only stop the second account, and would shut out people sharing a computer.

## Adding a game

1. Add the engine name to `GameEngine` in `wgames-shared` and its session DTO.
2. Write a service extending `BaseGameService` in `wgames-api/src/features/game/<engine>/`, and register it in `SERVICES` in `games.controller.ts`.
3. Add a migration with the new `game_engine` value and the game rows. All migrations share a transaction, so the type is recreated rather than extended (see `0022_add_alveo_game`).
   History, calendar, ranking and skins only take the `lexiq` engine today; the home page summarizes Alveo apart.
4. Build its screen in the front from the `ui` components.

## Decisions

| Decision | Choice | Why |
| --- | --- | --- |
| Where the rules live | API only | The answer never reaches the client, so it cannot be read or cheated |
| API framework | Express 4 | Well known, enough for a JSON API |
| Data access | `pg` and SQL | A handful of tables; SQL stays readable and every query is visible |
| Game state | `jsonb` on the session | One table for every game, each engine owns its state shape |
| Concurrency | Compare and save on the state | Two tabs or a double click cannot apply a move twice |
| Guests | Real users with role `GUEST` | Progress is kept when they register, without any copy |
| Tokens | Short access token in memory, rotating refresh token in an `HttpOnly` cookie | Neither can be read by a page script; a stolen refresh token is detected |
| Cache | None | PostgreSQL answers fast enough at this size; add one when measurements say so |
| Shared code | `wgames-shared` workspace | DTOs typed once for both sides |
| Translations | Runtime `$localize` with JSON files | One build for every language |
