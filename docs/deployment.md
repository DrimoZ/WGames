# Deployment

WGames runs as four containers, started together by [`docker-compose.prod.yml`](../docker-compose.prod.yml):

| Service | Image | Role |
|---|---|---|
| `web` | built from `wgames-web/Dockerfile` | Caddy: serves the site, passes `/api/` and `/s/` (shared results) to the API, gets and renews the HTTPS certificate |
| `api` | built from `wgames-api/Dockerfile` | The API. On each start: migrations, then the word lists (idempotent, a few seconds) |
| `db` | `postgres:16-alpine` | The database, in the `db_data` volume |
| `backup` | `postgres:16-alpine` | A dump a day in `./backups`, the last 14 days kept |

Only `web` is reachable from outside (ports 80 and 443). The site and the API share one address, so there is
no cross-origin setup and the sign-in cookie stays first-party.

## First deployment

On a server with Docker and the domain's DNS pointing to it:

```sh
git clone https://github.com/DrimoZ/WGames.git && cd WGames
cp deploy/.env.example deploy/.env    # then fill it in: domain, secrets, SMTP
npm run deploy                         # or: docker compose -f docker-compose.prod.yml --env-file deploy/.env up -d --build
```

`npm run deploy` only needs npm for the shortcut; the `docker compose` line works without Node.
The first start takes a minute: images are built, Caddy asks Let's Encrypt for the certificate.

## Updating

```sh
git pull && npm run deploy
```

Compose rebuilds what changed and restarts it; the database and the certificates stay in their volumes.
`npm run deploy:logs` follows the API and Caddy logs.

## Settings (`deploy/.env`)

| Variable | |
|---|---|
| `SITE_ADDRESS` | The domain, `wgames.example`: HTTPS by itself. `:80` for plain HTTP (a test machine) |
| `PUBLIC_URL` | The address players type, with `https://` |
| `HTTP_PORT`, `HTTPS_PORT` | Published ports, 80 and 443 by default |
| `POSTGRES_PASSWORD`, `JWT_SECRET` | Long random values (`openssl rand -base64 48`). Changing `JWT_SECRET` signs every player out |
| `SMTP_URL`, `MAIL_FROM` | The email provider for password and confirmation links; the API refuses to start without them |
| `ADS_ENABLED` | `false` until an ad network is set up (its domains then go in the CSP of `deploy/Caddyfile`) |

## Security headers

`deploy/Caddyfile` sends HSTS, a strict Content Security Policy (no inline script: the theme is set by
`theme-init.js`), `nosniff`, a referrer policy and a permissions policy. Hashed files are cached for a year,
everything else is checked on every visit.

## Backups and restore

The `backup` service writes `backups/wgames-YYYY-MM-DD.sql.gz` every day and removes dumps older than 14 days.
Copy them off the server too (another place, one copy offline: see [security.md](security.md)). To restore one:

```sh
gunzip -c backups/wgames-2026-12-01.sql.gz | docker compose -f docker-compose.prod.yml --env-file deploy/.env exec -T db psql -U wgames wgames
```

Restore into an empty database, and test a restore from time to time.

## Administrators

No screen makes the first one. Create the account on the site, then:

```sh
docker compose -f docker-compose.prod.yml --env-file deploy/.env exec db psql -U wgames wgames -c "UPDATE users SET role = 'ADMIN' WHERE email = 'you@example.com'"
```

The profile page then links to the words to come (`/admin/words`).

## Before opening to players

See [legal.md](legal.md): name the host in `wgames-web/src/app/legal/site-info.ts`, set the contact address,
keep the host's logs one year at most.
