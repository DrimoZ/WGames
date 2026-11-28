# WGames

Plateforme de mini-jeux quotidiens : une partie rapide, le même défi pour tout le monde, des séries à entretenir et un résultat à partager.

Le premier jeu est un jeu de lettres à deviner (mot du jour, mode libre, mode difficile). Toute la logique de jeu vit côté API : le client n'affiche que ce que le serveur lui renvoie.

La vision produit est détaillée dans [docs/ambition.md](docs/ambition.md).

## Structure

| Dossier | Rôle |
| --- | --- |
| `wgames-api` | API REST (Node.js, Express, TypeScript, PostgreSQL) |
| `wgames-shared` | Types, DTO et utilitaires partagés entre l'API et le front |
| `wgames-web` | Front Angular |
| `docs` | Vision, architecture et documentation de l'API |
| `postman` | Collection Postman de l'API |

## Démarrage

Prérequis : Node.js 22+, Docker.

```bash
npm install
docker compose up -d postgres
cp wgames-api/.env.example wgames-api/.env   # puis renseigner JWT_SECRET (32 caractères min.)
npm run start:api   # http://localhost:8080/api/v1, les migrations s'appliquent au démarrage
npm run start:web   # http://localhost:4200
```

## Scripts

| Commande | Description |
| --- | --- |
| `npm run start:api` | Lance l'API en mode développement |
| `npm run start:web` | Lance le front |
| `npm run build:web` | Build de production du front |
| `npm run test:web` | Tests du front |
| `npm run test:api` | Tests de l'API |
| `npm run typecheck` | Vérification TypeScript de l'API |

## Documentation

- [API](docs/api.md)
- [Architecture](docs/architecture.md)
- [Design system](docs/design-system.md)

## Licence

[MIT](LICENSE)
