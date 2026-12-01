# Security

How WGames protects accounts and data, and what to do when something goes wrong.
Based on the CNIL password recommendation (deliberation 2022-100) and the CNIL personal data security
guide (2024 edition). See [legal.md](legal.md) for the legal side.

## In place

| Area | Measure | Where |
|---|---|---|
| Passwords | scrypt with a random salt, parameters stored with the hash; 12 to 128 characters with a lowercase, an uppercase and a digit | `system/password/password.service.ts` |
| Sign-in | Per address: 10 sign-ins a minute. Per account: locked 15 minutes after 10 failures, from any address. Unknown emails take the same time and the same lock, so neither tells which accounts exist | `security-middleware.service.ts`, `auth/sign-in-lock.ts` |
| Sessions | Short access token (15 min), refresh token in an `HttpOnly`, `Secure`, `SameSite=Strict` cookie scoped to `/api/v1/auth`, rotated on use, a reused one revokes its family | `auth.service.ts`, `auth.controller.ts` |
| Email change | Needs the current password and signs every device out | `user.service.ts` |
| Email links | Password reset (1 hour) and address confirmation (24 hours): random 32 bytes, only a SHA-256 hash stored, used once, sent in the URL fragment so no server logs it. A reset signs every device out. The reset answer is the same whether the account exists or not | `auth/account-email.service.ts` |
| Requests | Rate limits per address and route, CORS allow list, helmet headers (HSTS among them), no `X-Powered-By` | `api.service.ts` |
| Database | Parameterised queries only | repositories |
| Logs | Console only, no password, hash, email or IP address in them; the host must keep them one year at most (#84) | `system/logger` |
| Retention | Expired refresh tokens, guests after 30 days, accounts after 2 years without activity | `api.service.ts` |
| Dependencies | `npm audit` before each release | below |

## Known and accepted

- `glob` / `minimatch` (moderate, ReDoS) reach the API only through `node-pg-migrate`, which reads our own
  migration folder, never user input. The fix needs a major upgrade of `node-pg-migrate`; take it when it ships.
- An unconfirmed address can still play: the owner of the address can always take the account back with
  the password reset, which proves the address.

## Before going live (#84)

- HTTPS only, with a recent TLS version, HSTS, and a Content Security Policy on the web app.
- Secrets (`JWT_SECRET`, database password, `SMTP_URL`) from the host's secret store, never in the repository.
- An email provider (SMTP) with SPF, DKIM and DMARC set on the domain, so the links do not land in spam.
- Backups: daily, one copy in another place and one offline, encrypted, and a restore tested regularly
  (CNIL guide, fiche 18).

## If personal data leaks

A breach is any loss, theft, leak, or unwanted change or access to personal data, even accidental.

1. **Contain**: close the hole, rotate `JWT_SECRET` (signs every device out) and any leaked secret.
2. **Assess** within hours: what data, how many people, how likely and how serious the harm is.
3. **Record** it in the breach register below, even when nothing has to be notified.
4. **Tell the CNIL within 72 hours** of finding it if there is a risk to people
   ([notifications.cnil.fr](https://notifications.cnil.fr/notifications/index)). Missing facts can follow in a second step.
5. **Tell the players concerned** if the risk is high (for example, password hashes leaked): what happened,
   what was done, and to change the password here and wherever it was reused.

### Breach register

| Found on | What happened | Data and people concerned | Consequences | Measures taken | CNIL notified | Players told |
|---|---|---|---|---|---|---|
| | | | | | | |
