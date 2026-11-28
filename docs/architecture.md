# Architecture Plateforme Mini-Jeux — API-First & Modulaire

> Analyse Senior Dev · Contrainte principale : toute la logique métier côté API, le front n'est qu'une coquille d'affichage. Prévu pour accueillir plusieurs mini-jeux à terme.

---

## 1. Vision macro — Ce qu'on construit vraiment

Ce n'est pas juste "un clone de Wordle". C'est une **plateforme de mini-jeux** dont Wordle est le premier locataire. L'architecture doit le refléter dès le départ.

```
┌─────────────────────────────────────────────────────────┐
│                    PLATEFORME MINI-JEUX                  │
│                                                         │
│  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌────────┐  │
│  │  Wordle  │  │ Futur #2 │  │ Futur #3 │  │  ...   │  │
│  └──────────┘  └──────────┘  └──────────┘  └────────┘  │
│                                                         │
│  ┌─────────────────────────────────────────────────────┐ │
│  │           API Gateway (shared)                      │ │
│  │  Auth · Rate limiting · Logging · Routing           │ │
│  └─────────────────────────────────────────────────────┘ │
│                                                         │
│  ┌────────────┐  ┌──────────────┐  ┌─────────────────┐  │
│  │  Core API  │  │  Games API   │  │  Players API    │  │
│  │  (shared)  │  │  (par jeu)   │  │  (shared)       │  │
│  └────────────┘  └──────────────┘  └─────────────────┘  │
└─────────────────────────────────────────────────────────┘
```

---

## 2. Principe fondamental — Séparation des responsabilités

### Ce que l'API fait (TOUT le métier)
- Valider qu'un mot existe dans le dictionnaire
- Calculer le feedback (vert/jaune/gris) sur une tentative
- Déterminer le mot du jour
- Vérifier si la partie est gagnée ou perdue
- Persister et retourner l'état de session d'un joueur
- Calculer et retourner les statistiques
- Générer le texte de partage

### Ce que le Front fait (SEULEMENT)
- Afficher l'état reçu de l'API
- Capturer les inputs utilisateur (frappe, clic)
- Envoyer les actions à l'API
- Jouer les animations sur les réponses reçues
- Gérer les états de chargement et d'erreur

**Règle d'or : si le front peut tricher en manipulant le JS, c'est que la logique est au mauvais endroit.**

---

## 3. Architecture API

### 3.1 Stack recommandée

```
Runtime     : Node.js 20+ (LTS)
Framework   : Hono  ← léger, TypeScript natif, Edge-compatible, parfait pour du gaming
              (alternative : Fastify si besoin d'un écosystème plus large)
Validation  : Zod (schemas partagés front/back via un package commun)
ORM         : Prisma (migrations versionnées, DX excellente)
Base        : PostgreSQL (état des parties, stats, dictionnaire)
Cache       : Redis (session de partie en cours, rate limiting, mot du jour)
Auth        : JWT access token (15min) + refresh token (7j) rotatif
              OU sessions cookie HttpOnly selon le contexte plateforme
Deploy      : Docker · Railway / Render / VPS selon le budget
```

### 3.2 Structure du monorepo

```
/
├── packages/
│   └── shared/                    # Partagé front + back
│       ├── types/
│       │   ├── api.ts             # Types des requêtes/réponses API
│       │   ├── game.ts            # Types métier (GameState, LetterState...)
│       │   └── player.ts          # Types joueur et stats
│       └── schemas/
│           └── wordle.ts          # Zod schemas (validés des 2 côtés)
│
├── apps/
│   ├── api/                       # Backend
│   │   ├── src/
│   │   │   ├── core/              # Infrastructure partagée
│   │   │   │   ├── auth/          # Middleware JWT
│   │   │   │   ├── cache/         # Wrapper Redis
│   │   │   │   ├── db/            # Client Prisma
│   │   │   │   ├── errors/        # Classes d'erreurs + handler global
│   │   │   │   ├── logger/        # Pino logger
│   │   │   │   └── rateLimit/     # Rate limiter par route
│   │   │   │
│   │   │   ├── games/             # Module générique "jeu"
│   │   │   │   ├── game.interface.ts   # Contrat que chaque jeu doit implémenter
│   │   │   │   ├── game.router.ts      # Routes communes /games/:gameId/...
│   │   │   │   └── game.registry.ts    # Enregistrement des jeux disponibles
│   │   │   │
│   │   │   ├── wordle/            # Module Wordle (1er jeu)
│   │   │   │   ├── wordle.engine.ts    # Algorithme pur (évaluateGuess, etc.)
│   │   │   │   ├── wordle.service.ts   # Logique métier (startGame, submitGuess...)
│   │   │   │   ├── wordle.router.ts    # Routes spécifiques Wordle
│   │   │   │   ├── wordle.repository.ts # Accès DB (sessions, stats)
│   │   │   │   └── words/
│   │   │   │       ├── playable.ts     # ~2000 mots jouables
│   │   │   │       └── accepted.ts     # ~10000 mots acceptés
│   │   │   │
│   │   │   └── players/           # Module joueur (shared)
│   │   │       ├── player.service.ts
│   │   │       └── player.repository.ts
│   │   │
│   │   └── prisma/
│   │       └── schema.prisma
│   │
│   └── web/                       # Frontend (React)
│       └── src/
│           ├── api/               # Couche d'appels API (une fonction par endpoint)
│           ├── games/
│           │   └── wordle/        # UI Wordle uniquement
│           └── shared/            # Composants UI partagés entre jeux
│
└── docs/
    └── adr/                       # Architecture Decision Records
```

### 3.3 Le contrat IGame — clé de la modularité

Chaque futur mini-jeu doit implémenter cette interface. C'est le contrat qui rend la plateforme extensible.

```typescript
// apps/api/src/games/game.interface.ts

export interface IGameSession {
  sessionId: string;
  gameId: string;         // 'wordle', 'future-game-2', etc.
  playerId: string;
  status: 'playing' | 'won' | 'lost' | 'abandoned';
  startedAt: Date;
  endedAt?: Date;
  metadata: Record<string, unknown>; // données spécifiques au jeu
}

export interface IGameResult {
  session: IGameSession;
  score?: number;
  shareText?: string;     // texte emojis pour partager
}

export interface IGame {
  readonly gameId: string;
  readonly displayName: string;
  readonly version: string;

  // Démarrer ou reprendre une session
  startSession(playerId: string, options?: Record<string, unknown>): Promise<IGameSession>;

  // Jouer un coup (générique : pour Wordle c'est soumettre un mot)
  submitAction(sessionId: string, action: unknown): Promise<IGameSession>;

  // Récupérer l'état courant (sans tricher : pas le mot cible exposé)
  getSession(sessionId: string, playerId: string): Promise<IGameSession>;

  // Terminer proprement
  abandonSession(sessionId: string): Promise<void>;

  // Stats du joueur pour ce jeu
  getPlayerStats(playerId: string): Promise<Record<string, unknown>>;
}
```

---

## 4. API Endpoints — Contrat REST

### 4.1 Endpoints partagés (tous les jeux)

```
POST   /api/v1/auth/register
POST   /api/v1/auth/login
POST   /api/v1/auth/refresh
DELETE /api/v1/auth/logout

GET    /api/v1/games                          # Liste des jeux disponibles
GET    /api/v1/games/:gameId                  # Infos d'un jeu

GET    /api/v1/players/me                     # Profil du joueur connecté
GET    /api/v1/players/me/stats               # Stats globales (tous jeux)
GET    /api/v1/players/me/stats/:gameId       # Stats pour un jeu précis
GET    /api/v1/players/me/sessions?gameId=... # Historique des parties
```

### 4.2 Endpoints Wordle

```
# Démarrer ou récupérer la partie du jour
POST   /api/v1/games/wordle/sessions/today
→ Idempotent : si une session existe déjà pour ce joueur aujourd'hui, la retourne

# Récupérer une session en cours
GET    /api/v1/games/wordle/sessions/:sessionId

# Soumettre un mot
POST   /api/v1/games/wordle/sessions/:sessionId/guesses
body : { guess: "CRANE" }

# Partager le résultat (génère le texte emojis)
GET    /api/v1/games/wordle/sessions/:sessionId/share

# Leaderboard du jour
GET    /api/v1/games/wordle/leaderboard/today
```

### 4.3 Schéma des réponses API

**Convention stricte : toutes les réponses suivent la même enveloppe.**

```typescript
// packages/shared/types/api.ts

type ApiResponse<T> =
  | { success: true;  data: T;      error: null }
  | { success: false; data: null;   error: ApiError };

interface ApiError {
  code: string;           // 'WORD_NOT_IN_DICTIONARY', 'SESSION_EXPIRED', etc.
  message: string;        // message lisible (pour le dev)
  userMessage?: string;   // message à afficher à l'utilisateur (optionnel)
}
```

**Exemple : réponse à un submit de guess**

```typescript
// Ce que l'API retourne après POST /guesses
interface WordleGuessResponse {
  guess: string;
  feedback: LetterFeedback[];   // tableau de 5 éléments
  board: WordleRow[];           // état complet de la grille (sans le mot cible)
  attemptsLeft: number;
  gameStatus: 'playing' | 'won' | 'lost';
  // Si terminé :
  solution?: string;            // révélé uniquement quand la partie est finie
  stats?: WordlePlayerStats;    // retournées immédiatement à la fin
}

type LetterFeedback = {
  letter: string;
  state: 'correct' | 'present' | 'absent';
};
```

---

## 5. Schéma de base de données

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

// Session générique — les données spécifiques au jeu sont dans `state` (JSON)
model GameSession {
  id         String    @id @default(cuid())
  gameId     String
  playerId   String
  status     String    @default("playing") // playing | won | lost | abandoned
  state      Json      // état complet spécifique au jeu (board Wordle, etc.)
  startedAt  DateTime  @default(now())
  endedAt    DateTime?
  dateKey    String?   // pour les jeux "daily" : "2024-03-15"

  game       Game      @relation(fields: [gameId], references: [id])
  player     Player    @relation(fields: [playerId], references: [id])

  @@unique([gameId, playerId, dateKey])  // 1 partie par joueur par jour par jeu
  @@index([playerId, gameId])
}

// Stats agrégées par joueur et par jeu
model PlayerGameStats {
  id                  String  @id @default(cuid())
  playerId            String
  gameId              String
  gamesPlayed         Int     @default(0)
  gamesWon            Int     @default(0)
  currentStreak       Int     @default(0)
  maxStreak           Int     @default(0)
  lastPlayedDate      String?
  // données spécifiques au jeu stockées en JSON
  extraStats          Json    @default("{}")
  // Pour Wordle : { guessDistribution: { "1": 0, "2": 5, ... } }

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

## 6. Logique Wordle côté API — détail

### 6.1 State stocké en DB (champ `state` JSON)

```typescript
// Ce qui est stocké dans GameSession.state pour Wordle
interface WordleSessionState {
  targetWord: string;         // stocké côté serveur, JAMAIS envoyé au front pendant la partie
  guesses: {
    word: string;
    feedback: LetterFeedback[];
  }[];
  keyboardState: Record<string, 'correct' | 'present' | 'absent'>;
  attemptsLeft: number;
}
```

### 6.2 Flow complet d'un submit

```
Client                        API
  │                             │
  │  POST /guesses {guess:"CRANE"}
  │──────────────────────────────►│
  │                             │
  │                         1. Vérifier auth (JWT middleware)
  │                         2. Charger la session depuis Redis (cache)
  │                            → sinon depuis PostgreSQL
  │                         3. Valider : session existe + status === 'playing'
  │                         4. Valider : guess est dans la liste acceptée
  │                            → 422 si non : { code: 'WORD_NOT_IN_DICTIONARY' }
  │                         5. Valider : ce mot n'a pas déjà été joué
  │                            → 422 si oui : { code: 'ALREADY_GUESSED' }
  │                         6. evaluateGuess(guess, targetWord) → feedback[]
  │                         7. Mettre à jour state (board, keyboardState, attemptsLeft)
  │                         8. Déterminer gameStatus (won/lost/playing)
  │                         9. Persister en DB + invalider cache Redis
  │                        10. Si terminé : mettre à jour PlayerGameStats
  │                        11. Construire et retourner WordleGuessResponse
  │                            (sans targetWord si playing, avec si terminé)
  │◄──────────────────────────────│
  │  200 { feedback, board, ... }
```

### 6.3 Gestion du mot du jour — côté serveur

```typescript
// wordle.service.ts

class WordleService {
  async getDailyWord(dateKey: string): Promise<string> {
    // 1. Vérifier le cache Redis (TTL jusqu'à minuit)
    const cached = await redis.get(`wordle:daily:${dateKey}`);
    if (cached) return cached;

    // 2. Calculer depuis l'index déterministe
    const epoch = new Date('2024-01-01').getTime();
    const today = new Date(dateKey).getTime();
    const index = Math.floor((today - epoch) / 86_400_000) % PLAYABLE_WORDS.length;
    const word = PLAYABLE_WORDS[index];

    // 3. Cacher jusqu'à minuit
    const secondsUntilMidnight = this.getSecondsUntilMidnight();
    await redis.setEx(`wordle:daily:${dateKey}`, secondsUntilMidnight, word);

    return word;
  }
}
```

---

## 7. Frontend — La coquille d'affichage

### 7.1 Principe : le front ne sait jamais le mot cible

Le front reçoit uniquement :
- Le board (les mots joués + leur feedback)
- Le statut de la partie
- Les stats (quand la partie est terminée)
- Le mot cible (uniquement quand `status === 'lost'` ou `'won'`)

### 7.2 Couche API côté front — centralisée

```typescript
// apps/web/src/api/wordle.api.ts
// Toute la communication avec l'API passe par ces fonctions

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

### 7.3 État local du front — minimal

```typescript
// apps/web/src/games/wordle/store/wordle.store.ts
// Le store ne fait que refléter ce que l'API retourne

interface WordleFrontState {
  sessionId: string | null;
  board: WordleRow[];           // reçu de l'API
  keyboardState: Record<string, LetterState>; // reçu de l'API
  gameStatus: 'idle' | 'loading' | 'playing' | 'won' | 'lost';
  attemptsLeft: number;
  solution?: string;            // reçu de l'API seulement si partie terminée
  currentInput: string;         // SEUL état vraiment local : ce que le joueur est en train de taper
  isSubmitting: boolean;        // état de chargement du submit
  error: string | null;         // message d'erreur à afficher
}
```

---

## 8. Sécurité

| Menace | Mitigation |
|---|---|
| Mot cible exposé | Jamais envoyé tant que `status === 'playing'` |
| Triche par rejeu de requêtes | Validation côté API : mot déjà essayé → 422 |
| Spam de soumissions | Rate limit : 10 req/min par joueur par session |
| JWT volé | Access token court (15min), refresh rotatif |
| Injection dans le guess | Validation Zod : `/^[A-Z]{5}$/` (ou avec accents selon la langue) |
| Brute force auth | Rate limit sur `/auth/login` : 5 tentatives/15min par IP |

---

## 9. Ajouter un nouveau jeu — Ce que ça demande

Quand on voudra ajouter le mini-jeu #2, voilà exactement ce qu'il faudra faire :

**Backend :**
1. Créer `apps/api/src/[game-name]/` avec engine + service + router + repository
2. Implémenter `IGame`
3. Enregistrer dans `game.registry.ts`
4. Ajouter une migration Prisma si le jeu a des tables spécifiques (sinon le champ `state` JSON suffit)

**Frontend :**
1. Créer `apps/web/src/games/[game-name]/` avec les composants UI
2. Créer le fichier `[game-name].api.ts`
3. Brancher sur les routes partagées `/api/v1/games/[game-id]/...`

**Zéro modification** du code existant des autres jeux ou du core. C'est le principe Open/Closed.

---

## 10. Plan d'implémentation

### Phase 0 — Fondations plateforme (2–3 jours)
- [ ] Monorepo (Turborepo ou pnpm workspaces)
- [ ] Package `shared` avec types et schemas Zod
- [ ] API core : auth, middleware, error handler, logger
- [ ] Prisma schema + migration initiale
- [ ] Redis setup
- [ ] Structure `IGame` + registry

### Phase 1 — Wordle MVP (3–4 jours)
- [ ] `wordle.engine.ts` avec tests unitaires (l'algo pur)
- [ ] `wordle.service.ts` (startSession, submitGuess, getSession)
- [ ] `wordle.repository.ts` (CRUD sessions + stats)
- [ ] Endpoints REST Wordle
- [ ] Front : grille + clavier + appels API

### Phase 2 — Polish (2–3 jours)
- [ ] Animations front
- [ ] Endpoint share
- [ ] Stats et modal résultat
- [ ] Leaderboard quotidien
- [ ] Rate limiting complet

### Phase 3 — Prêt pour le jeu #2
- [ ] Documentation `IGame` + guide "ajouter un jeu"
- [ ] Composants UI partagés entre jeux (layout, modal, toast, nav)
- [ ] CI/CD pipeline

---

## Résumé des décisions clés (ADR)

| Décision | Choix | Raison |
|---|---|---|
| Framework API | Hono | Léger, TypeScript natif, 0 overhead, edge-compatible |
| Modularité jeux | Interface `IGame` + registry | Open/Closed : ajouter sans modifier |
| État jeu en DB | JSON dans `GameSession.state` | Flexible pour N jeux différents sans N tables |
| Cache | Redis | Mot du jour + sessions actives = lecture très fréquente |
| Mot cible | Jamais exposé côté client | Sécurité de base, anti-triche |
| Monorepo | pnpm workspaces | Package `shared` entre front et back sans duplication |
| Validation | Zod (shared) | Même schema validé des deux côtés, zéro désync |