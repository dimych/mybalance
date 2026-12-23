---
type: guide
status: active
system: mybalance
entities: [forecast, wallets, payments, income-sources, rest-api, mcp-server, postgres]
answers:
  - how to run the app and its database locally
  - how to run unit and e2e tests
  - which REST endpoints exist and what they accept
  - how to connect to the MCP server and which tools it has
  - where each layer of the code lives
  - how the app is deployed and how login works
related: [docs/spec.md, docs/mcp.md, docs/deploy.md]
source_files: [src/server/services/, src/app/api/, src/server/mcp.ts, src/proxy.ts, src/server/auth/, src/client/, docker-compose.yml, deploy/Dockerfile, .github/workflows/deploy-prod-dokploy.yaml, package.json]
last_reviewed: 2026-12-23
---
# MyBalance

## Summary

Developer guide for MyBalance, a local single-user home-finance forecaster built on Next.js and PostgreSQL. It covers local setup, the layered architecture (service layer with REST API and MCP adapters), the REST endpoint list, MCP connection and tool names, deployment and login, tests, schema migrations and the code layout.

Personal home-finance forecaster: *with the money I have now, can I pay everything I planned — and from which month will I not?*

Product decisions live in [docs/spec.md](docs/spec.md).

## Pages

- **Forecast** (`/`) — month table: to pay, unpaid, (income), balance before/after. Year switcher, "with / without income" mode, red rows and a banner from the first month the money runs out.
- **Payments** (`/payments`) — planned payments (amount, currency, date, category, tag, description), "paid" checkbox, copy forward N months, filters.
- **Wallets & income** (`/wallets`) — current balances per wallet (USD, EUR, GEL, BYN, KZT, BTC → USD) and monthly income sources.

## Run locally

```bash
pnpm install
pnpm db:up        # Postgres 17 in Docker on localhost:55440
pnpm db:migrate   # apply migrations from ./drizzle
pnpm dev          # http://127.0.0.1:3000
```

Data lives in `./data/postgres` (bind mount, git-ignored) — back up or delete that folder to back up or reset the DB. Exchange rates come from open.er-api.com (fiat) and CoinGecko (BTC) and are cached in the DB for 24h.

## Architecture

```
browser (TanStack Query) ──► REST  /api/*      ─┐
Claude Code / MCP client ──► MCP   /api/mcp    ─┼─► services (src/server/services) ──► Postgres
                                                 │    validation (Zod), money rules, forecast
src/proxy.ts guards /api/*: loopback Host only, no cross-site Origin, JSON bodies only
```

All business rules live in the service layer; route handlers and MCP tools are thin adapters.

**Login.** Local runs are anonymous and listen on `127.0.0.1` only (Next.js and Postgres).
The deployed Docker image (`AUTH_ENABLED=1`) requires a Google sign-in (Better Auth) for an email in
`ALLOWED_EMAILS`; MCP and scripts use the admin bearer token `MCP_TOKEN`.

## REST API

All money in responses: `amountMinor` (minor units: cents, satoshi for BTC), `amount` (decimal string),
`usdMinor` (USD cents at today's rate). Errors: `{ "error": { "code", "message", "issues" } }` with 400/404/409.

| Method & path | Body / query |
|---|---|
| `GET /api/forecast` | `?year=2026&income=1` |
| `GET /api/wallets` · `POST /api/wallets` | `{ name, currency, amount, note? }` |
| `PATCH /api/wallets/:id` · `DELETE /api/wallets/:id` | any wallet fields |
| `GET /api/income-sources` · `POST` · `PATCH /:id` · `DELETE /:id` | `{ name, amount, currency?, tag, description?, enabled? }` |
| `GET /api/payments` | `?month=YYYY-MM&categoryId=&tag=&status=paid\|unpaid` |
| `POST /api/payments` | one payment or an array (one transaction): `{ amount, currency?, dueDate, category \| categoryId, tag, description?, paid? }` |
| `PATCH /api/payments/:id` · `DELETE /api/payments/:id` | any payment fields, e.g. `{ "paid": true }` |
| `POST /api/payments/:id/copy` | `{ months }` |
| `GET /api/categories` · `DELETE /api/categories/:id` | delete fails with 409 if used |
| `GET /api/tags` · `GET /api/rates` | |

```bash
curl -s -X POST http://127.0.0.1:3000/api/payments -H 'Content-Type: application/json' \
  -d '{"amount":"800","dueDate":"2027-01-01","category":"Rent","tag":"rent"}'
```

## MCP

Streamable HTTP endpoint at `http://127.0.0.1:3000/api/mcp` (works while `pnpm dev` / `pnpm start` runs).
`.mcp.json` registers it for Claude Code in this folder (approve it on the next start).
Full reference — connection, every tool's arguments and results, errors, examples: [docs/mcp.md](docs/mcp.md).

Tools: `get_forecast`, `get_rates`, `list_wallets`, `add_wallet`, `update_wallet`, `delete_wallet`,
`list_income_sources`, `add_income_source`, `update_income_source`, `delete_income_source`,
`list_payments`, `add_payments` (bulk, all-or-nothing), `update_payment`, `delete_payment`,
`copy_payment_forward`, `list_categories`, `delete_category`.

## Deploy

Push to `main` → GitHub Actions runs all tests, builds `deploy/Dockerfile`, pushes `ghcr.io/dimych/mybalance:production`
and triggers the Dokploy webhook. One-time setup (Dokploy, Google OAuth client, env vars, webhook secret) and
operations: [docs/deploy.md](docs/deploy.md).

## Tests

```bash
pnpm test        # unit tests (Vitest): forecast math, money/date helpers
pnpm test:e2e    # test Postgres (port 55441, tmpfs) + migrations + build, then Playwright (UI, REST API, MCP, auth mode)
pnpm test:all    # both
```

E2E tests use the locally installed Google Chrome (`channel: "chrome"`), so no Playwright browser download is needed. They never call the rates API (`RATES_OFFLINE=1` in `.env.test`, rates are seeded). Two servers run from one build: anonymous on port 3100 and auth mode (`AUTH_ENABLED=1`, fake Google credentials) on port 3101.

## Schema changes

Edit `src/db/schema.ts`, then:

```bash
pnpm db:generate --name <change>
pnpm db:migrate
```

## Layout

```
src/server/services/  business logic + validation: wallets, income, payments, categories, rates, forecast
src/server/http.ts    route-handler wrapper (JSON, errors)
src/server/mcp.ts     MCP tools over the services
src/app/api/          REST route handlers
src/proxy.ts          request guard: anonymous localhost mode / Google session + bearer token in auth mode
src/server/auth/      Better Auth (Google, stateless) + allow-list and token checks
src/instrumentation*  startup: required auth env check, migrations (RUN_MIGRATIONS=1)
deploy/Dockerfile     production image (standalone); workflow in .github/workflows/
src/client/           fetch client + TanStack Query options and mutations
src/lib/              shared pure code: forecast math, money, dates, currencies, API types
src/app/              pages (client views on TanStack Query)
e2e/                  Playwright tests: UI, API, MCP
```

> Local runs have no authentication by design; the deployed image always requires a login (see docs/deploy.md).
