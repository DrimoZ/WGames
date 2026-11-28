# Mini-Games Platform Architecture: API-First and Modular

> Main constraint: all business logic lives in the API, the front end only displays state. The platform is meant to host several mini-games over time.

---

## 1. What we are building

This is not just "a Wordle clone". It is a **mini-games platform** and Wordle is its first game. The architecture should reflect that from the start.

```
┌─────────────────────────────────────────────────────────┐
│                  MINI-GAMES PLATFORM                    │
│                                                         │
│  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌────────┐  │
│  │  Wordle  │  │ Future #2│  │ Future #3│  │  ...   │  │
│  └──────────┘  └──────────┘  └──────────┘  └────────┘  │
│                                                         │
│  ┌─────────────────────────────────────────────────────┐ │
│  │           API Gateway (shared)                      │ │
│  │  Auth · Rate limiting · Logging · Routing           │ │
│  └─────────────────────────────────────────────────────┘ │
│                                                         │
│  ┌────────────┐  ┌──────────────┐  ┌─────────────────┐  │
│  │  Core API  │  │  Games API   │  │  Players API    │  │
│  │  (shared)  │  │  (per game)  │  │  (shared)       │  │
│  └────────────┘  └──────────────┘  └─────────────────┘  │
└─────────────────────────────────────────────────────────┘
```

---

## 2. Separation of responsibilities

### What the API does (all the business logic)
- Check that a word exists in the dictionary
- Compute the feedback (green/yellow/grey) for a guess
- Pick the word of the day
- Decide whether the game is won or lost
- Persist and return a player's session state
- Compute and return statistics
- Generate the share text

### What the front end does (and nothing more)
- Display the state received from the API
- Capture user input (key presses, clicks)
- Send actions to the API
- Play animations on the responses
- Handle loading and error states

**Rule of thumb: if the front end can cheat by tampering with the JS, the logic is in the wrong place.**

---

## 3. API architecture

### 3.1 Recommended stack

```
Runtime     : Node.js 20+ (LTS)
Framework   : Hono  ← lightweight, native TypeScript, edge-compatible, a good fit for games
              (alternative: Fastify if a larger ecosystem is needed)
Validation  : Zod (schemas shared between front and back through a common package)
ORM         : Prisma (versioned migrations, good DX)
Database    : PostgreSQL (game state, stats, dictionary)
Cache       : Redis (in-progress game session, rate limiting, word of the day)
Auth        : JWT access token (15min) + rotating refresh token (7d)
              OR HttpOnly cookie sessions depending on the platform context
Deploy      : Docker · Railway / Render / VPS depending on budget
```

### 3.2 Monorepo structure

```
/
├── packages/
│   └── shared/                    # Shared by front + back
│       ├── types/
│       │   ├── api.ts             # API request/response types
│       │   ├── game.ts            # Domain types (GameState, LetterState...)
│       │   └── player.ts          # Player and stats types
│       └── schemas/
│           └── wordle.ts          # Zod schemas (validated on both sides)
│
├── apps/
│   ├── api/                       # Backend
│   │   ├── src/
│   │   │   ├── core/              # Shared infrastructure
│   │   │   │   ├── auth/          # JWT middleware
│   │   │   │   ├── cache/         # Redis wrapper
│   │   │   │   ├── db/            # Prisma client
│   │   │   │   ├── errors/        # Error classes + global handler
│   │   │   │   ├── logger/        # Pino logger
│   │   │   │   └── rateLimit/     # Per-route rate limiter
│   │   │   │
│   │   │   ├── games/             # Generic "game" module
│   │   │   │   ├── game.interface.ts   # Contract every game must implement
│   │   │   │   ├── game.router.ts      # Common routes /games/:gameId/...
│   │   │   │   └── game.registry.ts    # Registers the available games
│   │   │   │
│   │   │   ├── wordle/            # Wordle module (first game)
│   │   │   │   ├── wordle.engine.ts    # Pure algorithm (evaluateGuess, etc.)
│   │   │   │   ├── wordle.service.ts   # Business logic (startGame, submitGuess...)
│   │   │   │   ├── wordle.router.ts    # Wordle-specific routes
│   │   │   │   ├── wordle.repository.ts # DB access (sessions, stats)
│   │   │   │   └── words/
│   │   │   │       ├── playable.ts     # ~2000 playable words
│   │   │   │       └── accepted.ts     # ~10000 accepted words
│   │   │   │
│   │   │   └── players/           # Player module (shared)
│   │   │       ├── player.service.ts
│   │   │       └── player.repository.ts
│   │   │
│   │   └── prisma/
│   │       └── schema.prisma
│   │
│   └── web/                       # Frontend (React)
│       └── src/
│           ├── api/               # API call layer (one function per endpoint)
│           ├── games/
│           │   └── wordle/        # Wordle UI only
│           └── shared/            # UI components shared between games
│
└── docs/
    └── adr/                       # Architecture Decision Records
```

### 3.3 The IGame contract

Every future mini-game must implement this interface. This contract is what makes the platform extensible.

```typescript
// apps/api/src/games/game.interface.ts

export interface IGameSession {
  sessionId: string;
  gameId: string;         // 'wordle', 'future-game-2', etc.
  playerId: string;
  status: 'playing' | 'won' | 'lost' | 'abandoned';
  startedAt: Date;
  endedAt?: Date;
  metadata: Record<string, unknown>; // game-specific data
}

export interface IGameResult {
  session: IGameSession;
  score?: number;
  shareText?: string;     // emoji text for sharing
}

export interface IGame {
  readonly gameId: string;
  readonly displayName: string;
  readonly version: string;

  // Start or resume a session
  startSession(playerId: string, options?: Record<string, unknown>): Promise<IGameSession>;

  // Play a move (generic: for Wordle it means submitting a word)
  submitAction(sessionId: string, action: unknown): Promise<IGameSession>;

  // Get the current state (no cheating: the target word is not exposed)
  getSession(sessionId: string, playerId: string): Promise<IGameSession>;

  // End cleanly
  abandonSession(sessionId: string): Promise<void>;

  // Player stats for this game
  getPlayerStats(playerId: string): Promise<Record<string, unknown>>;
}
```

---

## 4. API endpoints: REST contract

### 4.1 Shared endpoints (all games)

```
POST   /api/v1/auth/register
POST   /api/v1/auth/login
POST   /api/v1/auth/refresh
DELETE /api/v1/auth/logout

GET    /api/v1/games                          # List of available games
GET    /api/v1/games/:gameId                  # Details of a game

GET    /api/v1/players/me                     # Logged-in player's profile
GET    /api/v1/players/me/stats               # Overall stats (all games)
GET    /api/v1/players/me/stats/:gameId       # Stats for one game
GET    /api/v1/players/me/sessions?gameId=... # Game history
```

### 4.2 Wordle endpoints

```
# Start or get today's game
POST   /api/v1/games/wordle/sessions/today
→ Idempotent: if a session already exists for this player today, it is returned

# Get an in-progress session
GET    /api/v1/games/wordle/sessions/:sessionId

# Submit a word
POST   /api/v1/games/wordle/sessions/:sessionId/guesses
body : { guess: "CRANE" }

# Share the result (generates the emoji text)
GET    /api/v1/games/wordle/sessions/:sessionId/share

# Today's leaderboard
GET    /api/v1/games/wordle/leaderboard/today
```

### 4.3 API response shape

**Strict convention: every response uses the same envelope.**

```typescript
// packages/shared/types/api.ts

type ApiResponse<T> =
  | { success: true;  data: T;      error: null }
  | { success: false; data: null;   error: ApiError };

interface ApiError {
  code: string;           // 'WORD_NOT_IN_DICTIONARY', 'SESSION_EXPIRED', etc.
  message: string;        // readable message (for developers)
  userMessage?: string;   // message to show to the user (optional)
}
```

**Example: response to a guess submission**

```typescript
// What the API returns after POST /guesses
interface WordleGuessResponse {
  guess: string;
  feedback: LetterFeedback[];   // array of 5 items
  board: WordleRow[];           // full grid state (without the target word)
  attemptsLeft: number;
  gameStatus: 'playing' | 'won' | 'lost';
  // When the game is over:
  solution?: string;            // only revealed once the game is over
  stats?: WordlePlayerStats;    // returned right away at the end
}

type LetterFeedback = {
  letter: string;
  state: 'correct' | 'present' | 'absent';
};
```

---

## 5. Database schema

```prisma
// prisma/schema.prisma

model Player {
  id            String    @id @default(cuid())
  email         String    @unique
  username      String    @unique
  passwordHash  String
  createdAt     DateTime  @default(now())
  updatedAt     DateTime  @updatedAt
  sessions      GameSession[]
  stats         PlayerGameStats[]
  refreshTokens RefreshToken[]
}

model Game {
  id          String        @id  // 'wordle', 'game2', etc.
  displayName String
  isActive    Boolean       @default(true)
  sessions    GameSession[]
  stats       PlayerGameStats[]
}

// Generic session: game-specific data lives in `state` (JSON)
model GameSession {
  id         String    @id @default(cuid())
  gameId     String
  playerId   String
  status     String    @default("playing") // playing | won | lost | abandoned
  state      Json      // full game-specific state (Wordle board, etc.)
  startedAt  DateTime  @default(now())
  endedAt    DateTime?
  dateKey    String?   // for daily games: "2024-03-15"

  game       Game      @relation(fields: [gameId], references: [id])
  player     Player    @relation(fields: [playerId], references: [id])

  @@unique([gameId, playerId, dateKey])  // 1 game per player per day per game type
  @@index([playerId, gameId])
}

// Aggregated stats per player and per game
model PlayerGameStats {
  id                  String  @id @default(cuid())
  playerId            String
  gameId              String
  gamesPlayed         Int     @default(0)
  gamesWon            Int     @default(0)
  currentStreak       Int     @default(0)
  maxStreak           Int     @default(0)
  lastPlayedDate      String?
  // game-specific data stored as JSON
  extraStats          Json    @default("{}")
  // For Wordle: { guessDistribution: { "1": 0, "2": 5, ... } }

  player              Player  @relation(fields: [playerId], references: [id])
  game                Game    @relation(fields: [gameId], references: [id])

  @@unique([playerId, gameId])
}

model RefreshToken {
  id        String   @id @default(cuid())
  token     String   @unique
  playerId  String
  expiresAt DateTime
  player    Player   @relation(fields: [playerId], references: [id])
}
```

---

## 6. Wordle logic in the API

### 6.1 State stored in the DB (`state` JSON field)

```typescript
// What is stored in GameSession.state for Wordle
interface WordleSessionState {
  targetWord: string;         // kept on the server, never sent to the front end during the game
  guesses: {
    word: string;
    feedback: LetterFeedback[];
  }[];
  keyboardState: Record<string, 'correct' | 'present' | 'absent'>;
  attemptsLeft: number;
}
```

### 6.2 Full submit flow

```
Client                        API
  │                             │
  │  POST /guesses {guess:"CRANE"}
  │──────────────────────────────►│
  │                             │
  │                         1. Check auth (JWT middleware)
  │                         2. Load the session from Redis (cache)
  │                            → otherwise from PostgreSQL
  │                         3. Validate: session exists + status === 'playing'
  │                         4. Validate: guess is in the accepted list
  │                            → 422 if not: { code: 'WORD_NOT_IN_DICTIONARY' }
  │                         5. Validate: this word has not been played already
  │                            → 422 if it has: { code: 'ALREADY_GUESSED' }
  │                         6. evaluateGuess(guess, targetWord) → feedback[]
  │                         7. Update state (board, keyboardState, attemptsLeft)
  │                         8. Work out gameStatus (won/lost/playing)
  │                         9. Persist to the DB + invalidate the Redis cache
  │                        10. If the game is over: update PlayerGameStats
  │                        11. Build and return WordleGuessResponse
  │                            (without targetWord while playing, with it once over)
  │◄──────────────────────────────│
  │  200 { feedback, board, ... }
```

### 6.3 Word of the day on the server

```typescript
// wordle.service.ts

class WordleService {
  async getDailyWord(dateKey: string): Promise<string> {
    // 1. Check the Redis cache (TTL until midnight)
    const cached = await redis.get(`wordle:daily:${dateKey}`);
    if (cached) return cached;

    // 2. Compute from the deterministic index
    const epoch = new Date('2024-01-01').getTime();
    const today = new Date(dateKey).getTime();
    const index = Math.floor((today - epoch) / 86_400_000) % PLAYABLE_WORDS.length;
    const word = PLAYABLE_WORDS[index];

    // 3. Cache until midnight
    const secondsUntilMidnight = this.getSecondsUntilMidnight();
    await redis.setEx(`wordle:daily:${dateKey}`, secondsUntilMidnight, word);

    return word;
  }
}
```

---

## 7. Front end: a display layer

### 7.1 The front end never knows the target word

The front end only receives:
- The board (the words played and their feedback)
- The game status
- The stats (once the game is over)
- The target word (only when `status === 'lost'` or `'won'`)

### 7.2 Front-end API layer, in one place

```typescript
// apps/web/src/api/wordle.api.ts
// All communication with the API goes through these functions

import type { ApiResponse, WordleGuessResponse, WordleSession } from '@platform/shared';

const BASE = '/api/v1/games/wordle';

export const wordleApi = {
  startOrGetTodaySession: (): Promise<ApiResponse<WordleSession>> =>
    post(`${BASE}/sessions/today`),

  getSession: (sessionId: string): Promise<ApiResponse<WordleSession>> =>
    get(`${BASE}/sessions/${sessionId}`),

  submitGuess: (sessionId: string, guess: string): Promise<ApiResponse<WordleGuessResponse>> =>
    post(`${BASE}/sessions/${sessionId}/guesses`, { guess }),

  getShareText: (sessionId: string): Promise<ApiResponse<{ text: string }>> =>
    get(`${BASE}/sessions/${sessionId}/share`),
};
```

### 7.3 Minimal front-end state

```typescript
// apps/web/src/games/wordle/store/wordle.store.ts
// The store only mirrors what the API returns

interface WordleFrontState {
  sessionId: string | null;
  board: WordleRow[];           // from the API
  keyboardState: Record<string, LetterState>; // from the API
  gameStatus: 'idle' | 'loading' | 'playing' | 'won' | 'lost';
  attemptsLeft: number;
  solution?: string;            // from the API, only once the game is over
  currentInput: string;         // the only truly local state: what the player is typing
  isSubmitting: boolean;        // submit loading state
  error: string | null;         // error message to display
}
```

---

## 8. Security

| Threat | Mitigation |
|---|---|
| Target word exposed | Never sent while `status === 'playing'` |
| Cheating by replaying requests | API-side validation: word already tried → 422 |
| Submission spam | Rate limit: 10 req/min per player per session |
| Stolen JWT | Short access token (15min), rotating refresh token |
| Injection through the guess | Zod validation: `/^[A-Z]{5}$/` (or with accents depending on the language) |
| Auth brute force | Rate limit on `/auth/login`: 5 attempts/15min per IP |

---

## 9. Adding a new game

When we add mini-game #2, this is what it takes:

**Backend:**
1. Create `apps/api/src/[game-name]/` with engine + service + router + repository
2. Implement `IGame`
3. Register it in `game.registry.ts`
4. Add a Prisma migration if the game needs its own tables (otherwise the `state` JSON field is enough)

**Frontend:**
1. Create `apps/web/src/games/[game-name]/` with the UI components
2. Create the `[game-name].api.ts` file
3. Wire it to the shared routes `/api/v1/games/[game-id]/...`

No changes to the existing code of other games or of the core. This is the Open/Closed principle.

---

## 10. Implementation plan

### Phase 0: platform foundations (2–3 days)
- [ ] Monorepo (Turborepo or pnpm workspaces)
- [ ] `shared` package with types and Zod schemas
- [ ] Core API: auth, middleware, error handler, logger
- [ ] Prisma schema + initial migration
- [ ] Redis setup
- [ ] `IGame` structure + registry

### Phase 1: Wordle MVP (3–4 days)
- [ ] `wordle.engine.ts` with unit tests (the pure algorithm)
- [ ] `wordle.service.ts` (startSession, submitGuess, getSession)
- [ ] `wordle.repository.ts` (sessions + stats CRUD)
- [ ] Wordle REST endpoints
- [ ] Front end: grid + keyboard + API calls

### Phase 2: polish (2–3 days)
- [ ] Front-end animations
- [ ] Share endpoint
- [ ] Stats and result modal
- [ ] Daily leaderboard
- [ ] Full rate limiting

### Phase 3: ready for game #2
- [ ] `IGame` documentation + "add a game" guide
- [ ] UI components shared between games (layout, modal, toast, nav)
- [ ] CI/CD pipeline

---

## Key decisions (ADR)

| Decision | Choice | Reason |
|---|---|---|
| API framework | Hono | Lightweight, native TypeScript, no overhead, edge-compatible |
| Game modularity | `IGame` interface + registry | Open/Closed: add games without modifying existing code |
| Game state in the DB | JSON in `GameSession.state` | Flexible for N different games without N tables |
| Cache | Redis | Word of the day + active sessions are read very often |
| Target word | Never exposed to the client | Basic security, anti-cheat |
| Monorepo | pnpm workspaces | `shared` package between front and back without duplication |
| Validation | Zod (shared) | Same schema validated on both sides, no drift |
