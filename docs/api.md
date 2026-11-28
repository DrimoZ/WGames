# WGames API — Documentation

**Version** `1.0.0` · **Base URL** `http://localhost:8080/api/v1` · **Format** JSON

---

## Conventions générales

Toutes les routes retournent un `ReturnDto` enveloppant la réponse :

```json
{
  "status": "success" | "error" | "auth_error",
  "errors": [],
  "data": { ... } | null,
  "meta": {
    "timestamp": "2026-06-20T14:00:00.000Z",
    "requestId": "uuid-v4",
    "version": "0.0.1",
    "uptimeSeconds": 3600
  }
}
```

### Headers communs

| Header | Valeur | Obligatoire |
|---|---|---|
| `Content-Type` | `application/json` | Oui (body) |
| `Authorization` | `Bearer <accessToken>` | Routes protégées |
| `x-request-id` | UUID v4 custom (optionnel) | Non |

Si `x-request-id` est absent ou invalide, le serveur en génère un et le retourne dans le header de réponse `x-request-id`. Si l'ID a été généré côté serveur, le header `x-request-id-source: generated` est ajouté.

### Codes HTTP utilisés

| Code | Signification |
|---|---|
| `200` | Succès |
| `201` | Ressource créée |
| `400` | Requête invalide (validation, credentials incorrects) |
| `401` | Non authentifié (token absent, invalide, expiré) |
| `403` | Authentifié mais rôle insuffisant |
| `404` | Ressource introuvable |
| `409` | Conflit (email déjà utilisé) |
| `422` | Violation de contrainte référentielle |
| `429` | Trop de requêtes (rate limiting) |
| `500` | Erreur serveur interne |

### Rate limiting

Trois niveaux appliqués en cascade (premier qui bloque gagne) :

| Règle | Limite | Cible |
|---|---|---|
| Anti brute-force | `maxRequests / 3` (min 5) | `POST /api/v1/auth/*` par IP+route |
| Mutations | `maxRequests / 2` (min 10) | `POST / PUT / PATCH` par IP+route |
| Globale | `maxRequests` (défaut 100) | Toutes routes par IP |

Headers retournés : `X-RateLimit-Limit`, `X-RateLimit-Remaining`, `X-RateLimit-Reset`, `Retry-After` (si bloqué).

---

## Authentification

Le système utilise deux tokens :

- **Access token** (JWT HS256) — court-lived (défaut 15 min), passé dans le header `Authorization: Bearer`
- **Refresh token** (opaque) — long-lived (défaut 30 jours), stocké dans un cookie `HttpOnly` nommé `rt`, envoyé automatiquement par le navigateur uniquement vers les routes `/api/v1/auth/*` (refresh et logout)

Le refresh token est **rotatif** : chaque appel à `/refresh` invalide l'ancien token et émet un nouveau couple. Si un token déjà révoqué est réutilisé, toute la session est immédiatement invalidée (détection de vol).

---

## Routes Auth — `/api/v1/auth`

### POST `/api/v1/auth/register`

Crée un compte utilisateur et ouvre une session.

**Accès** Public

**Body**
```json
{
  "email": "user@example.com",
  "displayName": "John Doe",
  "password": "Secure123pass"
}
```

| Champ | Type | Règles |
|---|---|---|
| `email` | string | Format email valide, normalisé en lowercase |
| `displayName` | string | 2–80 caractères |
| `password` | string | 12–128 caractères, doit contenir minuscule + majuscule + chiffre |

**Réponse** `201`
```json
{
  "status": "success",
  "data": {
    "user": {
      "id": "uuid",
      "email": "user@example.com",
      "displayName": "John Doe",
      "role": "USER",
      "createdAt": "2026-06-20T14:00:00.000Z",
      "updatedAt": "2026-06-20T14:00:00.000Z"
    },
    "accessToken": "eyJ...",
    "expiresIn": 900
  },
  "errors": [],
  "meta": { ... }
}
```

Le cookie `rt` (refresh token) est posé automatiquement dans la réponse.

**Erreurs possibles**

| Code | `errors[0].code` | Cause |
|---|---|---|
| `400` | `PASSWORD_POLICY_LENGTH` | Mot de passe trop court ou trop long |
| `400` | `PASSWORD_POLICY_COMPLEXITY` | Mot de passe ne respecte pas la complexité |
| `400` | `INVALID_EMAIL` | Format email invalide |
| `400` | `INVALID_DISPLAY_NAME` | Display name hors limites |
| `409` | `CONFLICT` | Email déjà enregistré |

---

### POST `/api/v1/auth/login`

Ouvre une session avec des credentials existants.

**Accès** Public

**Body**
```json
{
  "email": "user@example.com",
  "password": "Secure123pass"
}
```

**Réponse** `200`
```json
{
  "status": "success",
  "data": {
    "user": { ... },
    "accessToken": "eyJ...",
    "expiresIn": 900
  },
  "errors": [],
  "meta": { ... }
}
```

Le cookie `rt` est posé automatiquement.

**Erreurs possibles**

| Code | `errors[0].code` | Cause |
|---|---|---|
| `400` | `INVALID_CREDENTIALS` | Email ou mot de passe incorrect (message volontairement générique) |
| `429` | `RATE_LIMIT_EXCEEDED` | Trop de tentatives depuis cette IP |

---

### POST `/api/v1/auth/refresh`

Renouvelle l'access token à partir du refresh token cookie.

**Accès** Public — le cookie `rt` doit être présent (posé automatiquement par login/register)

**Body** Aucun

**Réponse** `200`
```json
{
  "status": "success",
  "data": {
    "accessToken": "eyJ...",
    "expiresIn": 900
  },
  "errors": [],
  "meta": { ... }
}
```

Un nouveau cookie `rt` remplace l'ancien (rotation).

**Erreurs possibles**

| Code | `errors[0].code` | Cause |
|---|---|---|
| `400` | `MISSING_REFRESH_TOKEN` | Cookie `rt` absent |
| `401` | `INVALID_TOKEN` | Token invalide ou réutilisation détectée (toute la session est révoquée) |
| `401` | `EXPIRED_TOKEN` | Refresh token expiré |

---

### POST `/api/v1/auth/logout`

Révoque le refresh token de la session courante.

**Accès** Public — le cookie `rt` doit être présent

**Body** Aucun

**Réponse** `200`
```json
{
  "status": "success",
  "data": { "loggedOut": true },
  "errors": [],
  "meta": { ... }
}
```

Le cookie `rt` est effacé. Idempotent — ne retourne pas d'erreur si le token est déjà révoqué ou absent.

---

### POST `/api/v1/auth/logout-all`

Révoque **tous** les refresh tokens de l'utilisateur (toutes les sessions, tous les appareils).

**Accès** Authentifié (`Authorization: Bearer <accessToken>`)

**Body** Aucun

**Réponse** `200`
```json
{
  "status": "success",
  "data": {
    "loggedOut": true,
    "allSessionsRevoked": true
  },
  "errors": [],
  "meta": { ... }
}
```

Invalide également tous les access tokens existants via `tokens_valid_after`.

**Erreurs possibles**

| Code | `errors[0].code` | Cause |
|---|---|---|
| `401` | `MISSING_TOKEN` | Header `Authorization` absent |
| `401` | `INVALID_TOKEN` | Access token invalide |
| `401` | `EXPIRED_TOKEN` | Access token expiré — appeler `/refresh` d'abord |

---

### GET `/api/v1/auth/me`

Retourne le profil de l'utilisateur authentifié (données fraîches depuis la DB).

**Accès** Authentifié

**Réponse** `200`
```json
{
  "status": "success",
  "data": {
    "id": "uuid",
    "email": "user@example.com",
    "displayName": "John Doe",
    "role": "USER",
    "createdAt": "2026-06-20T14:00:00.000Z",
    "updatedAt": "2026-06-20T14:00:00.000Z"
  },
  "errors": [],
  "meta": { ... }
}
```

---

## Routes Users — `/api/v1/users`

### GET `/api/v1/users/me`

Retourne le profil de l'utilisateur connecté.

**Accès** Authentifié

**Réponse** `200` — voir `UserDto` ci-dessous.

---

### PATCH `/api/v1/users/me`

Met à jour l'email ou le display name de l'utilisateur connecté.

**Accès** Authentifié

**Body** (tous les champs sont optionnels)
```json
{
  "email": "newemail@example.com",
  "displayName": "New Name",
  "currentPassword": "Secure123pass"
}
```

> ⚠️ Si `email` est fourni, `currentPassword` est **obligatoire**. Le changement d'email révoque toutes les sessions existantes.

**Réponse** `200` — `UserDto` mis à jour.

**Erreurs possibles**

| Code | `errors[0].code` | Cause |
|---|---|---|
| `400` | `PASSWORD_REQUIRED` | Email modifié sans fournir `currentPassword` |
| `400` | `PASSWORD_INVALID` | `currentPassword` incorrect |
| `400` | `INVALID_EMAIL` | Format email invalide |
| `400` | `INVALID_DISPLAY_NAME` | Display name hors limites |
| `409` | `CONFLICT` | Nouvel email déjà utilisé |

---

### PATCH `/api/v1/users/me/password`

Change le mot de passe et révoque toutes les sessions.

**Accès** Authentifié

**Body**
```json
{
  "currentPassword": "Secure123pass",
  "newPassword": "NewSecure456pass"
}
```

**Réponse** `200`
```json
{
  "status": "success",
  "data": { "passwordChanged": true },
  "errors": [],
  "meta": { ... }
}
```

Toutes les sessions (refresh tokens) sont révoquées après le changement. L'access token courant reste valide jusqu'à son expiration naturelle mais sera rejeté par le guard `tokens_valid_after`.

**Erreurs possibles**

| Code | `errors[0].code` | Cause |
|---|---|---|
| `400` | `PASSWORD_INVALID` | `currentPassword` incorrect |
| `400` | `PASSWORD_POLICY_*` | `newPassword` ne respecte pas la politique |

---

### DELETE `/api/v1/users/me`

Supprime définitivement le compte de l'utilisateur connecté.

**Accès** Authentifié

**Body**
```json
{
  "currentPassword": "Secure123pass"
}
```

**Réponse** `200`
```json
{
  "status": "success",
  "data": { "deleted": true },
  "errors": [],
  "meta": { ... }
}
```

**Erreurs possibles**

| Code | `errors[0].code` | Cause |
|---|---|---|
| `400` | `PASSWORD_INVALID` | `currentPassword` incorrect |
| `404` | `USER_NOT_FOUND` | Utilisateur introuvable (cas exceptionnel) |

---

## Routes Admin — `/api/v1/users` (rôle ADMIN requis)

Toutes ces routes nécessitent `Authorization: Bearer <accessToken>` avec un token dont le payload contient `"role": "ADMIN"`.

---

### POST `/api/v1/users`

Crée un utilisateur (sans envoyer d'email de bienvenue).

**Accès** ADMIN

**Body**
```json
{
  "email": "user@example.com",
  "displayName": "John Doe",
  "password": "Secure123pass",
  "role": "USER"
}
```

| Champ | Type | Défaut | Valeurs possibles |
|---|---|---|---|
| `role` | string | `USER` | `GUEST` `USER` `ADMIN` |

**Réponse** `201` — `UserDto` créé.

---

### GET `/api/v1/users`

Liste les utilisateurs avec pagination.

**Accès** ADMIN

**Query params**

| Param | Type | Défaut | Max |
|---|---|---|---|
| `limit` | number | `50` | `200` |
| `offset` | number | `0` | — |

**Exemple** `GET /api/v1/users?limit=20&offset=40`

**Réponse** `200`
```json
{
  "status": "success",
  "data": {
    "users": [ { ...UserDto }, { ...UserDto } ],
    "total": 142,
    "limit": 20,
    "offset": 40
  },
  "errors": [],
  "meta": { ... }
}
```

---

### GET `/api/v1/users/:id`

Retourne un utilisateur par son UUID.

**Accès** ADMIN

**Réponse** `200` — `UserDto`.

**Erreurs possibles**

| Code | `errors[0].code` | Cause |
|---|---|---|
| `404` | `USER_NOT_FOUND` | UUID inconnu |

---

### PATCH `/api/v1/users/:id`

Met à jour l'email, le display name ou le rôle d'un utilisateur.

**Accès** ADMIN

**Body** (tous les champs sont optionnels)
```json
{
  "email": "new@example.com",
  "displayName": "New Name",
  "role": "ADMIN"
}
```

Si `email` ou `role` sont modifiés, toutes les sessions de l'utilisateur sont révoquées.

**Réponse** `200` — `UserDto` mis à jour.

---

### PATCH `/api/v1/users/:id/role`

Met à jour uniquement le rôle d'un utilisateur.

**Accès** ADMIN

**Body**
```json
{
  "role": "ADMIN"
}
```

Révoque toutes les sessions de l'utilisateur.

**Réponse** `200` — `UserDto` mis à jour.

**Erreurs possibles**

| Code | `errors[0].code` | Cause |
|---|---|---|
| `400` | `INVALID_ROLE` | Valeur de rôle inconnue |
| `404` | `USER_NOT_FOUND` | UUID inconnu |

---

### DELETE `/api/v1/users/:id`

Supprime un utilisateur définitivement.

**Accès** ADMIN

**Réponse** `200`
```json
{
  "status": "success",
  "data": { "deleted": true },
  "errors": [],
  "meta": { ... }
}
```

**Erreurs possibles**

| Code | `errors[0].code` | Cause |
|---|---|---|
| `404` | `USER_NOT_FOUND` | UUID inconnu |

---

## Types de données

### UserDto

```typescript
{
  id: string;           // UUID v4
  email: string;        // Email normalisé (lowercase)
  displayName: string;  // 2–80 caractères
  role: "GUEST" | "USER" | "ADMIN";
  createdAt: string;    // ISO 8601
  updatedAt: string;    // ISO 8601
}
```

### Rôles

| Rôle | Description |
|---|---|
| `GUEST` | Non authentifié ou accès public minimal |
| `USER` | Utilisateur standard authentifié (rôle par défaut à l'inscription) |
| `ADMIN` | Accès complet à toutes les routes admin |

---

## Flux typiques

### Inscription et première utilisation

```
POST /auth/register          → reçoit accessToken + cookie rt
GET  /auth/me                → vérifie le profil (Authorization: Bearer <accessToken>)
```

### Session normale

```
POST /auth/login             → reçoit accessToken + cookie rt
GET  /users/me               → utilise accessToken
PATCH /users/me              → modifie son profil
...
[accessToken expiré après 15min]
POST /auth/refresh           → cookie rt envoyé automatiquement → reçoit nouveau accessToken
...
POST /auth/logout            → révoque la session
```

### Changement de mot de passe

```
PATCH /users/me/password     → { currentPassword, newPassword }
                               → toutes les sessions révoquées
POST  /auth/login            → re-login obligatoire
```

### Gestion admin des utilisateurs

```
POST /auth/login             → login avec compte ADMIN
GET  /users?limit=50         → liste paginée
GET  /users/:id              → détail d'un user
PATCH /users/:id/role        → { role: "ADMIN" }
DELETE /users/:id            → suppression
```

---

## Sécurité — Notes importantes

**Ne jamais stocker l'access token dans `localStorage`** — utiliser la mémoire de l'application (variable JS). Le refresh token est géré automatiquement via cookie `HttpOnly` et n'est pas accessible depuis JavaScript.

**Renouvellement proactif** — renouveler l'access token avant son expiration (ex: quand `expiresIn - elapsed < 60s`) plutôt qu'attendre une erreur `401 EXPIRED_TOKEN`.

**Détection de vol de session** — si une réponse `401 INVALID_TOKEN` est reçue sur `/auth/refresh`, toute la famille de sessions a été révoquée (réutilisation d'un token détectée). Rediriger vers le login.

**`tokens_valid_after`** — un changement de mot de passe ou un `logout-all` invalide tous les access tokens existants côté serveur, même non expirés. Un `401` sur une route protégée après ces actions est attendu — appeler `/auth/refresh` ou `/auth/login`.