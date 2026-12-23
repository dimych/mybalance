---
type: runbook
status: draft
system: mybalance
entities: [dokploy, ghcr, github-actions, docker-image, google-oauth, better-auth, postgres, mcp-server]
answers:
  - how a push to main gets deployed to Dokploy
  - how to set up Dokploy, GHCR and the deploy webhook the first time
  - how to create the Google OAuth client and which redirect URI to use
  - which environment variables the deployed app needs and what happens if one is missing
  - how to give a Gmail account access or take it away
related: [README.md, docs/mcp.md, docs/spec.md]
source_files: [.github/workflows/deploy-prod-dokploy.yaml, deploy/Dockerfile, .dockerignore, src/proxy.ts, src/server/auth/, src/instrumentation-node.ts, src/app/api/health/route.ts]
last_reviewed: 2026-12-23
---

# Runbook: deploy MyBalance to Dokploy

## Summary

Use this runbook to set up and operate the production deployment. A push to `main` runs all tests,
builds the Docker image, pushes it to GHCR and asks Dokploy to redeploy. The deployed app requires a Google
sign-in limited to the Gmail addresses in `ALLOWED_EMAILS`; MCP and scripts use an admin bearer token.
Local runs stay anonymous.

## How it works

1. Push to `main` (or **Actions → DEPLOY PROD (GHCR → Dokploy) → Run workflow**).
2. Job `test`: lint, typecheck, unit tests, e2e tests (UI, REST API, MCP, auth mode). A red test stops the deploy.
3. Job `build-and-deploy`: builds `deploy/Dockerfile` and pushes
   `ghcr.io/dimych/mybalance:production` (+ `:sha-<short>`, `:latest`), then POSTs a GitHub-like push payload
   to the Dokploy Deploy Webhook (`PRD_DOKPLOY_DEPLOY_WEBHOOK`). Dokploy pulls `:production` and restarts the app.
4. On start the container checks the auth variables (exits if any is missing) and applies pending Drizzle
   migrations (`RUN_MIGRATIONS=1`). Docker health check: `GET /api/health` (also checks the DB).

| Mode | When | Pages | `/api/*` | `/api/mcp` |
|---|---|---|---|---|
| Anonymous | local `pnpm dev` / `pnpm start`, e2e | open | loopback Host only | open (localhost) |
| Auth (`AUTH_ENABLED=1`) | Docker image | Google session with an allowed email, otherwise → `/sign-in` | session **or** `Bearer MCP_TOKEN` | `Bearer MCP_TOKEN` only |

Public in auth mode: `/sign-in`, `/api/auth/*` (Better Auth), `/api/health`. Sessions are stateless
(encrypted cookie, 30 days, no DB tables). The email allow-list is re-checked on every request.

## Preconditions

- A Dokploy server with a domain pointed at it (examples use `mybalance.example.com`).
- Admin access to the GitHub repo `dimych/mybalance` and to a Google Cloud project.

## Steps

### 1. Google OAuth client

1. Google Cloud Console → **APIs & Services → OAuth consent screen**: External; add the allowed Gmail
   addresses as test users (or publish the app). Scopes: `openid`, `email`, `profile`.
2. **Credentials → Create credentials → OAuth client ID → Web application**:
   - Authorized JavaScript origin: `https://mybalance.example.com`
   - Authorized redirect URI: `https://mybalance.example.com/api/auth/callback/google`
3. Copy the client ID and secret.

### 2. Secrets for the app

Generate two random values (one for `BETTER_AUTH_SECRET`, one for `MCP_TOKEN`):

```bash
openssl rand -base64 32
```

### 3. Dokploy

1. Database — either create a **PostgreSQL** service and copy its internal connection URL, or reuse an existing
   Postgres service on the same Dokploy server (services share the Dokploy network, so the app reaches it by its
   internal app name). For a shared Postgres, give MyBalance its own role and database: open the Postgres service →
   **Docker Terminal**, run `psql -U postgres`, then

   ```sql
   CREATE ROLE mybalance LOGIN PASSWORD '<password>';
   CREATE DATABASE mybalance OWNER mybalance;
   ```

   and use `postgres://mybalance:<password>@<postgres-internal-app-name>:5432/mybalance` as `DATABASE_URL`.
   Tables are created by the app's migrations on the first start.
2. Create an **Application** → Provider **Docker**:
   - Image: `ghcr.io/dimych/mybalance:production`
   - Registry: GHCR packages are private by default — either add registry `ghcr.io` with a GitHub PAT
     that has `read:packages`, or make the package public (GitHub → Packages → mybalance → Package settings).
3. Port `3000`; **Domains**: `mybalance.example.com` → container port `3000`, HTTPS on.
4. **Environment**:

| Variable | Value |
|---|---|
| `DATABASE_URL` | internal URL of the Dokploy Postgres |
| `BETTER_AUTH_URL` | `https://mybalance.example.com` (public URL, no trailing slash) |
| `BETTER_AUTH_SECRET` | random value from step 2 |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | from step 1 |
| `ALLOWED_EMAILS` | `me@gmail.com,wife@gmail.com` (commas or spaces, case-insensitive) |
| `MCP_TOKEN` | second random value from step 2 |

`AUTH_ENABLED=1` and `RUN_MIGRATIONS=1` are baked into the image; do not set them to anything else.

5. **Deployments → Webhook URL** → copy it.

### 4. GitHub

Repo **Settings → Secrets and variables → Actions → New repository secret**:
`PRD_DOKPLOY_DEPLOY_WEBHOOK` = the webhook URL from Dokploy. Or with the GitHub CLI (it prompts for the value):

```bash
gh secret set PRD_DOKPLOY_DEPLOY_WEBHOOK --repo dimych/mybalance
```

### 5. Deploy

Push to `main` or run the workflow manually. The first image push creates the GHCR package — if Dokploy cannot
pull it, check the registry credentials / package visibility from step 3.

### 6. MCP from Claude Code

```bash
claude mcp add --transport http --scope user mybalance-prod https://mybalance.example.com/api/mcp \
  --header "Authorization: Bearer <MCP_TOKEN>"
```

The same header works for the REST API (`curl -H "Authorization: Bearer <MCP_TOKEN>" .../api/forecast`).

## Verification

- GitHub Actions run is green; the last step logs `Dokploy webhook → HTTP 200`.
- Dokploy logs show `[startup] migrations applied` and the health check is healthy.
- `https://mybalance.example.com/api/health` → `{"ok":true}`.
- Opening the site redirects to `/sign-in`; an allowed Gmail lands on the forecast and sees its email + **Sign out**
  in the header; another Google account gets "This Google account is not allowed".
- `/api/wallets` without a session or token → `401`.

## Access management

- Give access: add the email to `ALLOWED_EMAILS` in Dokploy and redeploy (restart). With the consent screen in
  testing mode, also add it as a test user in Google Cloud.
- Take access away: remove the email and redeploy — the next request of that user is redirected to `/sign-in`.
- Rotate `MCP_TOKEN` or `BETTER_AUTH_SECRET`: set a new value and redeploy. A new auth secret signs everybody out.

## Rollback

Redeploy a previous image: in Dokploy set the image tag to an older `ghcr.io/dimych/mybalance:sha-<short>`
and deploy, or revert the commit on `main` and let the workflow run. Migrations are forward-only; a rollback
across a schema change needs a manual fix.

## Troubleshooting

| Symptom | Cause / fix |
|---|---|
| Container exits right away, log `[startup] AUTH_ENABLED=1 but these variables are not set: …` | set the listed variables in Dokploy |
| Log `[startup] migrations failed` | `DATABASE_URL` wrong or DB not reachable from the app |
| Google shows `redirect_uri_mismatch` | the redirect URI in Google must be exactly `<BETTER_AUTH_URL>/api/auth/callback/google` |
| "This Google account is not allowed" for your own account | email missing from `ALLOWED_EMAILS` (or not a test user in Google) |
| Workflow fails at "Trigger Dokploy deployment" | secret `PRD_DOKPLOY_DEPLOY_WEBHOOK` missing/outdated; HTTP code and body are in the log |
