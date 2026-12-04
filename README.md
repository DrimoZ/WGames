# WGames

Daily mini-games: one quick round, the same challenge for everyone, streaks to keep up and a result to share.

Lexiq is a word guessing game (word of the day, free play, hard mode); Alveo asks for words made of seven letters, the center one in each; Tandem is a grid of two marks solved by deduction. All the game logic lives in the API: the client only shows what the server sends back.

The product vision is in [docs/ambition.md](docs/ambition.md).

## Layout

| Folder | Role |
| --- | --- |
| `wgames-api` | REST API (Node.js, Express, TypeScript, PostgreSQL) |
| `wgames-shared` | Types, DTOs and helpers shared by the API and the front |
| `wgames-web` | Angular front |
| `docs` | Vision, architecture and API documentation |
| `postman` | Postman collection for the API |

## Getting started

Requirements: Node.js 22+, Docker.

```bash
npm install
docker compose up -d postgres
cp wgames-api/.env.example wgames-api/.env   # then set JWT_SECRET (32 characters min.)
npm run words:import   # runs the migrations and loads the word lists, safe to run again
npm run start:api   # http://localhost:8080/api/v1
npm run start:web   # http://localhost:4200
```

## Scripts

| Command | Description |
| --- | --- |
| `npm run start:api` | Start the API in development mode |
| `npm run start:web` | Start the front |
| `npm run build:web` | Production build of the front |
| `npm run test:web` | Front tests |
| `npm run test:api` | API unit tests |
| `npm run test:e2e` | API end-to-end tests, on their own `wgames_test` database and API (port 8090), recreated on each run |
| `npm run typecheck` | TypeScript check of the API |
| `npm run words:import` | Load the French and English word lists into the database |
| `npm run words:schedule -- 365` | Schedule the word of the day further ahead (the API keeps 30 days) |
| `npm run deploy` | Build and start everything in Docker for production, from `deploy/.env` (see [Deployment](docs/deployment.md)) |
| `npm run deploy:logs` | Follow the production API and web server logs |

## Continuous integration

Every pull request and every push to `main` runs [`.github/workflows/ci.yml`](.github/workflows/ci.yml) on a clean machine with its own PostgreSQL: install, typecheck, API and front tests, front build, then the end-to-end tests start an API on a fresh `wgames_test` database and play real games against it. A red run means something broke; the API log is printed when a step fails.

## Documentation

- [API](docs/api.md)
- [Architecture](docs/architecture.md)
- [Design system](docs/design-system.md)
- [Deployment](docs/deployment.md)
- [Legal and personal data](docs/legal.md)
- [Security](docs/security.md)

## License

[MIT](LICENSE)
