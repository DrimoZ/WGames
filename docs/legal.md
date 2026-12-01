# Legal and personal data

What French and EU law ask of WGames, what the site does about it, and what is left before going live.
Checked against the texts on 2026-12-01; read them again if this page is old.

## Decisions

| Topic | Decision |
|---|---|
| Publisher | Private individual, non-professional: anonymous, the host is named (LCEN art. 1-1 II). To revisit if ads become an income. |
| Contact | One dedicated address, set in `wgames-web/src/app/legal/site-info.ts` before launch. |
| Ads | Never personalised. With consent the network may set cookies to cap repeats and fight fraud; without, limited ads with no cookie. Free to turn off with an account. |
| Inactive accounts | Deleted after 2 years with no sign-in and no game. Guests after 30 days without a game. |
| Ad consent | Kept 6 months, then asked again. |

## Where each rule lives

| Rule | Source | In WGames |
|---|---|---|
| Identify the publisher, or the host for an anonymous individual | [LCEN art. 1-1, 1-2](https://www.legifrance.gouv.fr/loda/id/JORFTEXT000000801164) (since loi SREN, 21 May 2024) | `/legal` |
| Inform at collection: controller, purposes, legal bases, recipients, transfers, retention, rights, CNIL complaint | GDPR art. 13, [CNIL](https://www.cnil.fr/fr/conformite-rgpd-information-des-personnes-et-transparence) | `/privacy` |
| Rules of use, public display names, reports | Good practice, DSA notice-and-action for user content | `/terms` |
| Consent before non-essential cookies, refusing as easy as accepting, withdrawing as easy as giving | [CNIL, cookies](https://www.cnil.fr/fr/cookies-et-autres-traceurs/regles/cookies/que-dit-la-loi), deliberation 2020-091 | Consent banner, settings |
| Keep the choice about 6 months | CNIL deliberation 2020-092, §37-39 | `core/ads.ts` |
| Consent of a child under 15 given with a parent (consent-based processing only, not the account contract) | Loi 78-17 art. 45, [CNIL recommendation 4](https://www.cnil.fr/fr/recommandation-4-rechercher-le-consentement-dun-parent-pour-les-mineurs-de-moins-de-15-ans) | `/privacy`, only ads rely on consent |
| Personalised ads in the EEA need a Google-certified TCF CMP | [AdSense help 13554116](https://support.google.com/adsense/answer/13554116) | Avoided: no personalised ads |
| Limited retention, active base then deletion | [CNIL, durées de conservation](https://www.cnil.fr/fr/passer-laction/les-durees-de-conservation-des-donnees) | Cleanup jobs in `api.service.ts` |
| Access, portability, rectification, erasure | GDPR art. 15-20 | Profile: download, edit, delete |
| Passwords: hashed with a salt (scrypt, Argon2), 50 bits with an access restriction | [CNIL, mots de passe](https://www.cnil.fr/fr/mots-de-passe-recommandations-pour-maitriser-sa-securite), deliberation 2022-100 | scrypt, 12 characters, rate limits, lockout |
| Logs kept 6 months to 1 year, never with passwords | [CNIL guide, fiche 16](https://www.cnil.fr/fr/securite-tracer-les-operations) | Console logs without IP or email |
| Breach: internal register, CNIL within 72 h, people if high risk | GDPR art. 33-34, [CNIL fiche 19](https://www.cnil.fr/fr/securite-gerer-les-incidents-et-les-violations) | [security.md](security.md) |

## Before going live (#84)

- Give the publisher's identity to the host, then fill `SITE_INFO` (host name and address, contact address).
- Pick a host with servers in the EU, set its access logs to one year at most.
- AdSense: non-personalised ads only, and serve the slot without cookies until consent is `granted`.
- An email provider in the EU for the account emails, named as a processor (`SMTP_URL`, `MAIL_FROM`).
- HTTPS everywhere with HSTS, and backups (see [security.md](security.md)).
