---
type: spec
status: active
system: mybalance
entities: [forecast, wallets, payments, income-sources, categories, currencies, exchange-rates]
answers:
  - what the forecast table shows for past, current and future months
  - how overdue, paid payments and monthly income affect the forecast
  - which currencies are supported and where exchange rates come from
  - what fields wallets, payments and income sources have
  - which technical decisions were made and why
related: [README.md, docs/mcp.md, docs/deploy.md]
source_files: [src/lib/forecast.ts, src/lib/currencies.ts, src/server/services/, src/proxy.ts]
last_reviewed: 2026-12-23
---
# MyBalance — product spec

## Summary

Product rules agreed in the design interview (2026-12-22, updated 2026-12-23): what each page does, how the forecast rolls the balance forward and treats overdue, paid payments and monthly income, the supported currencies and rate sources, and the technical decisions (service layer, REST API, MCP, localhost-only binding, PostgreSQL, money in minor units).

Personal home-finance forecaster for one household. Runs locally without a login, or deployed behind a Google sign-in.
It does **not** track income/expense history. It answers one question:
*"With the money I have now, can I pay everything I planned — and from which month will I not?"*

Decided in the design interview on 2026-12-22.

## Pages

1. **Forecast** (`/`) — the month table (main page).
2. **Payments** (`/payments`) — planned payments: list, filters, create/edit/delete, "paid" toggle, copy forward.
3. **Wallets & income** (`/wallets`) — wallets (current balance) and monthly income sources.

UI language: English.

## Wallets

- Fields: name, currency (from the supported list), amount, optional note, `updatedAt`.
- Total balance = sum of all wallets converted to USD.
- If no wallet was updated for more than 7 days, show a "balance is stale" warning.

## Currencies

Only these currencies are supported (decided 2026-12-22): **USD, EUR, GEL, BYN, KZT (tenge), BTC**.
The list lives in `src/lib/currencies.ts`. Fiat amounts have 2 decimals; BTC has 8 (stored in satoshi).

## Exchange rates

- Fiat (EUR, GEL, BYN, KZT): `https://open.er-api.com/v6/latest/USD` (free, no key).
- BTC: `https://api.coingecko.com/api/v3/simple/price?ids=bitcoin&vs_currencies=usd` (free, no key) — open.er-api has no BTC.
- Cached in the DB, refreshed at most once per 24h (or right away if a supported currency is missing). If a source fails, its last stored rates are used.
- The page shows the rate date.
- Everything (wallets, payments, income) is converted to USD **at today's rate** — future rates do not exist.

## Planned payments

- Fields: amount, currency (default USD), date (day), category, one tag (free text, hashtag-like, autocomplete), optional description, `paid` checkbox.
- Categories: managed list, can be created inline from the form; a category with payments cannot be deleted.
- No recurrence rules. Each payment is entered by hand; a **"Copy N months forward"** action duplicates a payment to the next N months (same day, clamped to month end).
- `paid` does **not** change wallets. The user updates wallet balances by hand. A paid payment drops out of the forecast.

## Monthly income sources

- A snapshot of regular income, not a ledger: e.g. Salary 2 000 USD, YouTube 500 USD, Pet project 1 000 USD.
- Fields: name, monthly amount, currency, tag, optional description, `enabled` checkbox ("what if YouTube stops?").
- No dates, no "received" flag, no history.
- Added to **every month starting from the next month**. The current month's income is assumed to be already in the wallets.
- Not shown for past years.

## Forecast table

- Year switcher `◀ 2026 ▶` (`?year=`), default = current year. Future years are not selectable — they are already the tail of the current year.
- Mode switch `[Without income | With income]` (`?income=1`), default = without income.

### Rows

- **Current year:** January → December, extended to the last future month that has a planned payment.
- **Past year:** January → December.

### Columns

| Column | Past month | Current month | Future month |
|---|---|---|---|
| Month | ✓ | ✓ | ✓ |
| To pay (USD) | total planned, with paid/unpaid split | unpaid payments of this month **+ overdue** unpaid payments from all earlier months (shown separately, orange) | unpaid payments of that month |
| Unpaid (count) | ✓ (highlighted if > 0) | ✓ | ✓ |
| Income (only in "with income" mode) | — | — (already in balance) | sum of enabled sources |
| Balance before | — | total wallet balance (USD) | previous month's "after" |
| Balance after | — | before − to pay (+ income) | before − to pay (+ income) |

- Every row whose "after" < 0 is red. A banner above the table: *"Not enough money from Feb 2027 — short by $400"* (first negative month, its deficit).
- Clicking a month opens `/payments?month=YYYY-MM`.

## Technical decisions

- Next.js 16 (App Router, Cache Components), TypeScript, Tailwind CSS, Zod.
- Layers (decided 2026-12-23): **service layer** (`src/server/services`) holds all business rules and validation;
  a **REST API** (Route Handlers, `/api/*`) and an **MCP server** (Streamable HTTP, `/api/mcp`) are thin adapters over it;
  the **frontend** uses TanStack Query against the REST API (no Server Actions).
- Local runs: no auth by design — Next.js and Postgres listen on `127.0.0.1` only; `src/proxy.ts` rejects non-loopback Host,
  cross-site Origin and non-JSON bodies on `/api/*` (DNS rebinding / CSRF).
- Deployed (decided 2026-12-23): Dokploy, image from GHCR, deployed on every push to `main` after all tests pass.
  Login with Google via Better Auth (stateless, no auth tables) limited to the Gmail list in `ALLOWED_EMAILS`;
  MCP (and scripts) use an admin bearer token `MCP_TOKEN` — Google OAuth for MCP was considered and postponed.
  The image fails closed: without the auth variables it does not start.
- PostgreSQL 17 in Docker (`docker-compose.yml`, dev port 55440, data in `./data/postgres`, git-ignored; `docker-compose.test.yml`, test port 55441).
- Drizzle ORM + drizzle-kit migrations.
- Money is stored as integer minor units (cents; satoshi for BTC). Dates are `date` columns (`YYYY-MM-DD`), computed in the machine's local time zone.
- Forecast logic is a pure function (`src/lib/forecast.ts`) covered by Vitest unit tests; main flows covered by Playwright e2e tests.
- pnpm.
