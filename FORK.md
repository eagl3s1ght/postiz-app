# Postiz Fork Guide (Anton / Dirigenten)

This repository is a fork of [gitroomhq/postiz-app](https://github.com/gitroomhq/postiz-app) (AGPL-3.0).
Fork-only features live in separate paths so upstream updates stay easy.

## Upstream remote

```bash
git remote add upstream https://github.com/gitroomhq/postiz-app.git   # once
git fetch upstream
./scripts/fork-sync.sh                 # fetch + merge (default) + tests
./scripts/fork-sync.sh rebase          # optional: rebase instead of merge
```

`fork-sync.sh` **refuses to run on a dirty worktree**. Default strategy is **merge**.

## Feature flags / env

| Variable | Purpose |
|---|---|
| `FORK_INBOX_ENABLED=true` | Enables Facebook Page inbox + comment moderation API/UI. Off = upstream behaviour. |
| `NEXT_PUBLIC_FORK_INBOX_ENABLED=true` | Shows Inbox / Moderation nav + AGPL source link in the UI. |
| `PUBLIC_UPLOAD_BASE_URL` | When set **and** `STORAGE_PROVIDER=local`, media URLs handed to platforms (Meta / TikTok / Threads pull-from-URL) use this base instead of `FRONTEND_URL`. UI keeps `FRONTEND_URL`. Unset = upstream behaviour. |
| `FORK_FACEBOOK_WEBHOOK_VERIFY_TOKEN` | Meta webhook verify token (Messenger + feed). Compared timing-safe. |
| `FACEBOOK_APP_ID` / `FACEBOOK_APP_SECRET` | Existing Postiz Meta app credentials (signature validation uses the secret). |
| `FORK_COOKIE_DOMAIN` | Optional cookie Domain override (e.g. `tail707d15.ts.net`). Empty string = host-only cookie. When unset, cookie domain is PSL-aware via `tldts` `allowPrivateDomains` (Tailscale Serve safe). |

Also set `FRONTEND_URL=https://whitebox.tail707d15.ts.net:8443` (or your Serve URL) consistently.

## Required Meta app permissions

When `FORK_INBOX_ENABLED=true`, Facebook OAuth **requests** these additional scopes (on top of Postiz upstream):

- `pages_messaging` — Messenger conversations (list / read / reply)
- `pages_read_user_content` — read comments / user content on Page posts
- `pages_manage_metadata` — page subscriptions / webhook metadata

Already requested by upstream Postiz (still required and **enforced** by `checkScopes`):

- `pages_show_list`, `business_management`, `pages_manage_posts`
- `pages_manage_engagement`, `pages_read_engagement`, `read_insights`

Fork scopes are **requested but not enforced** by `checkScopes`, so declining them does not block connecting the Page. Inbox/Moderation then show a “missing inbox permissions — reconnect” state when Graph returns `#10` / `#200`.

Reconnect every Facebook Page after enabling the flag so the new scopes can be granted.

## Meta webhooks vs Tailscale (polling is primary)

Postiz behind **Tailscale Serve** (`https://…ts.net:8443`) is typically **not reachable from the public internet**, so Meta **cannot** deliver webhooks to it. **Polling is the real mechanism** for inbox and comments in this deployment:

- Conversations / messages / comments refresh about every **30s** (backed off on Graph rate-limit errors 4 / 17 / 32 / 613 and HTTP 429/502/503).
- `refreshWhenHidden: false` so background tabs do not keep hammering Graph.

Optional public webhook (only if you expose a public callback, e.g. via a tunnel):

1. Callback URL: `https://<public-backend>/fork/facebook/webhook`
2. Verify token: `FORK_FACEBOOK_WEBHOOK_VERIFY_TOKEN` (timing-safe compare)
3. Signatures: `X-Hub-Signature-256` with `FACEBOOK_APP_SECRET` (required; unsigned rejected)
4. Subscribe fields: `messages`, `messaging_postbacks`, `message_deliveries`, `message_reads`, `feed`
5. After connecting a Page: `POST /fork/inbox/:integrationId/subscribe` (or UI button)

## Cookie domain (Tailscale / PSL)

Upstream `getCookieUrlFromDomain` treated `*.ts.net` as `.ts.net` (public suffix), so browsers dropped the auth cookie (login loops — upstream `#1212`).

Fork fix in `libraries/helpers/src/subdomain/subdomain.management.ts`:

- `tldts` with `allowPrivateDomains: true` → `whitebox.tail707d15.ts.net` → `.tail707d15.ts.net`
- `app.example.com` → `.example.com` (unchanged)
- localhost / unresolvable → host-only (`Domain` omitted)
- Optional `FORK_COOKIE_DOMAIN` override

## `/api` behind TLS proxies

Bare `/api` used to absolute-redirect to `http://<host>:5000/api/`. Fork nginx adds a relative `308 /api/` for `location = /api` so Tailscale Serve keeps the external scheme/port. Prefer `/api/` with a trailing slash.

## New code locations (do not merge into upstream files)

- `libraries/nestjs-libraries/src/fork/` — Graph client, ID validation, inbox service, upload URL helper, flags, cookie tests
- `libraries/nestjs-libraries/src/dtos/fork/` — request DTOs
- `apps/backend/src/api/routes/fork/` — REST + webhook controllers
- `apps/frontend/src/components/fork/` — Inbox + moderation UI
- `apps/frontend/src/app/(app)/(site)/inbox/` and `.../moderation/` — thin route pages
- `scripts/fork-sync.sh`, `FORK.md`, `.github/workflows/fork-sync.yml`, `.github/workflows/fork-tests.yml`

## Touched upstream files (conflict surface)

Every edit in these files is marked with `// FORK:` (or `# FORK:`) comments and is additive / feature-flagged:

1. `libraries/nestjs-libraries/src/integrations/social/facebook.provider.ts` — request fork scopes; `checkScopes` uses upstream-only set
2. `libraries/nestjs-libraries/src/database/prisma/posts/posts.service.ts` — `PUBLIC_UPLOAD_BASE_URL` rewrite
3. `libraries/helpers/src/subdomain/subdomain.management.ts` — PSL-aware cookie domain
4. `apps/backend/src/api/api.module.ts` — register fork controllers/providers when enabled
5. `apps/frontend/src/components/layout/top.menu.tsx` — Inbox / Moderation nav when flagged
6. `libraries/react-shared-libraries/src/helpers/variable.context.tsx` — `forkInboxEnabled`
7. `apps/frontend/src/app/(app)/layout.tsx` — pass `forkInboxEnabled`
8. `apps/frontend/src/app/(extension)/layout.tsx` — default false
9. `apps/frontend/src/app/(provider)/layout.tsx` — default false
10. `var/docker/nginx.conf` — relative `/api` → `/api/` redirect
11. `.env.example` — fork env vars
12. `package.json` — `test:fork` script

No upstream Prisma models are altered. No new DB tables are required (live Graph API + client polling).

## Security

- Authenticated fork routes use `AuthMiddleware` + `GetOrgFromRequest`.
- Every Graph call resolves the Facebook integration with `organizationId` + `id`.
- Conversation / post / comment / PSID path params are validated with strict regexes and `encodeURIComponent`’d; injection attempts return **400**.
- Webhook signature + verify-token comparisons are timing-safe; secret required.
- Access tokens are never logged or returned in API responses.

## Tests / Docker

```bash
pnpm test:fork
docker build -f Dockerfile.dev -t postiz-app:fork .
```

## AGPL §13

When fork features are enabled in the UI, Inbox and Moderation show a visible link to the corresponding source: https://github.com/eagl3s1ght/postiz-app
