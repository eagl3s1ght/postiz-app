# Postiz Fork Guide (Anton / Dirigenten)

This repository is a fork of [gitroomhq/postiz-app](https://github.com/gitroomhq/postiz-app) (AGPL-3.0).
Fork-only features live in separate paths so upstream updates stay easy.

## Upstream remote

```bash
git remote add upstream https://github.com/gitroomhq/postiz-app.git   # once
git fetch upstream
./scripts/fork-sync.sh                 # fetch + rebase/merge + tests
```

Prefer `rebase` (default). Pass `merge` to merge instead:

```bash
./scripts/fork-sync.sh merge
```

## Feature flags / env

| Variable | Purpose |
|---|---|
| `FORK_INBOX_ENABLED=true` | Enables Facebook Page inbox + comment moderation API/UI. Off = upstream behaviour. |
| `PUBLIC_UPLOAD_BASE_URL` | When set **and** `STORAGE_PROVIDER=local`, media URLs handed to platforms (Meta / TikTok / Threads pull-from-URL) use this base instead of `FRONTEND_URL`. UI keeps `FRONTEND_URL`. Unset = upstream behaviour. |
| `FORK_FACEBOOK_WEBHOOK_VERIFY_TOKEN` | Meta webhook verify token (Messenger + feed). |
| `FACEBOOK_APP_ID` / `FACEBOOK_APP_SECRET` | Existing Postiz Meta app credentials (signature validation uses the secret). |
| `FORK_INBOX_POLL_FALLBACK=true` | Enables server-side polling helpers when webhooks cannot reach a tailnet-only host. |

Also set `NEXT_PUBLIC_FORK_INBOX_ENABLED=true` on the frontend so Inbox / Moderation nav items appear.

## Required Meta app permissions

When `FORK_INBOX_ENABLED=true`, Facebook OAuth requests these **additional** scopes (on top of Postiz upstream):

- `pages_messaging` — Messenger conversations (list / read / reply)
- `pages_read_user_content` — read comments / user content on Page posts
- `pages_manage_metadata` — page subscriptions / webhook metadata

Already requested by upstream Postiz (still required):

- `pages_show_list`, `business_management`, `pages_manage_posts`
- `pages_manage_engagement`, `pages_read_engagement`, `read_insights`

Reconnect every Facebook Page after enabling the flag so the new scopes are granted.

## Meta webhook setup

1. In Meta Developer Console → your app → Webhooks, subscribe the **Page** product.
2. Callback URL: `https://<your-public-backend>/fork/facebook/webhook`
3. Verify token: value of `FORK_FACEBOOK_WEBHOOK_VERIFY_TOKEN`
4. Subscribe fields: `messages`, `messaging_postbacks`, `message_deliveries`, `message_reads`, `feed` (for comments).
5. Signatures are validated with `X-Hub-Signature-256` using `FACEBOOK_APP_SECRET`. Invalid signatures are rejected.
6. After connecting a Page in Postiz, call `POST /fork/inbox/:integrationId/subscribe` (or use the UI) so the Page is subscribed to the app.

### Polling fallback (tailnet / no public webhook)

If Meta cannot reach your host (e.g. Tailscale-only), leave webhooks unconfigured and rely on the UI poll interval (conversations ~8s, thread ~5s, comments on demand / refresh). Optionally set `FORK_INBOX_POLL_FALLBACK=true` for documented poll helpers. No webhook = no realtime push; behaviour still matches Dirigenten's poll-based UX.

## New code locations (do not merge into upstream files)

- `libraries/nestjs-libraries/src/fork/` — Graph client, inbox/comments services, upload URL helper, flags
- `apps/backend/src/api/routes/fork/` — REST + webhook controllers
- `apps/frontend/src/components/fork/` — Inbox + moderation UI
- `apps/frontend/src/app/(app)/(site)/inbox/` and `.../moderation/` — thin route pages
- `scripts/fork-sync.sh`, `FORK.md`, `.github/workflows/fork-sync.yml`

## Touched upstream files (conflict surface)

Every edit in these files is marked with `// FORK:` (or `# FORK:`) comments and is additive / feature-flagged:

1. `libraries/nestjs-libraries/src/integrations/social/facebook.provider.ts` — optional extra OAuth scopes via `forkFacebookScopes`
2. `libraries/nestjs-libraries/src/database/prisma/posts/posts.service.ts` — `PUBLIC_UPLOAD_BASE_URL` rewrite in `updateMedia` return path
3. `apps/backend/src/api/api.module.ts` — register fork controllers/providers when enabled
4. `apps/frontend/src/components/layout/top.menu.tsx` — Inbox / Moderation nav when flagged
5. `libraries/react-shared-libraries/src/helpers/variable.context.tsx` — `forkInboxEnabled` flag
6. `apps/frontend/src/app/(app)/layout.tsx` — pass `forkInboxEnabled` into VariableContext
7. `apps/frontend/src/app/(extension)/layout.tsx` — same (default false)
8. `apps/frontend/src/app/(provider)/layout.tsx` — same (default false)
9. `.env.example` — document fork env vars
10. `package.json` — adds `test:fork` script only

No upstream Prisma models are altered. No new DB tables are required (live Graph API + client polling).

## Security

- All authenticated fork routes use the same `AuthMiddleware` + `GetOrgFromRequest` as the rest of Postiz.
- Every Graph call resolves the Facebook integration with `organizationId` + `id` (tenant isolation).
- Webhook signature validation is mandatory when `FACEBOOK_APP_SECRET` is set.
- Access tokens are never logged or returned in API responses.

## Docker

Same flow as upstream:

```bash
docker build -f Dockerfile.dev -t postiz-app:fork .
# replace ghcr.io/gitroomhq/postiz-app in compose with this image
```
