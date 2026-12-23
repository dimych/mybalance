---
type: api
status: draft
system: mybalance
entities: [mcp-server, forecast, wallets, payments, income-sources, categories, exchange-rates]
answers:
  - how to connect Claude Code (or another MCP client) to the MyBalance MCP server
  - which MCP tools exist, what arguments they take and what they return
  - how amounts, currencies, categories and dates must be passed to the tools
  - how tool errors look and when a bulk add is rolled back
  - how MCP is authorized locally (anonymous) and on the deployed app (admin bearer token)
related: [README.md, docs/spec.md, docs/deploy.md]
source_files: [src/server/mcp.ts, src/app/api/mcp/route.ts, src/server/services/, src/proxy.ts, src/server/auth/settings.ts, src/lib/api-types.ts, .mcp.json, e2e/mcp.spec.ts]
last_reviewed: 2026-12-23
---

# MyBalance MCP server

## Summary

MyBalance exposes an MCP server so an AI agent can read the forecast and manage wallets, payments and
income sources without SQL or the UI. It is a Streamable HTTP endpoint inside the Next.js app at
`http://127.0.0.1:3000/api/mcp`. Every tool is a thin adapter over the same service layer as the REST API,
so the agent gets exactly the same validation and numbers as the web pages. Locally the endpoint is anonymous;
on the deployed app it requires an admin bearer token. This document covers connecting, the 17 tools, data rules,
errors, examples and authorization.

## Connection

Local app (anonymous, only while `pnpm dev` / `pnpm start` runs, only on this machine):

| Option | How | Scope |
|---|---|---|
| Project config | `.mcp.json` in the repo root already registers `mybalance`; start Claude Code in the repo folder and approve the server | this folder only |
| User config | `claude mcp add --transport http --scope user mybalance http://127.0.0.1:3000/api/mcp` | every folder |

Deployed app (needs the admin token `MCP_TOKEN` from Dokploy, see [docs/deploy.md](deploy.md)):

```bash
claude mcp add --transport http --scope user mybalance-prod https://mybalance.example.com/api/mcp \
  --header "Authorization: Bearer <MCP_TOKEN>"
```

Check the connection in Claude Code with `/mcp`: `mybalance` should be connected, with 17 tools
(named `mcp__mybalance__<tool>` inside Claude Code).

Transport details:

- Stateless Streamable HTTP (`@modelcontextprotocol/server` v2, `createMcpHandler`): a fresh server per request, no sessions.
- Serves the 2026-07-28 protocol and falls back to stateless handling for 2025-era clients.
- `GET`, `POST` and `DELETE` on `/api/mcp` are passed to the handler (`src/app/api/mcp/route.ts`).

## Data rules

These rules apply to every tool. The services enforce them; the tool schemas only describe them to the model.

- **Currencies:** only `USD`, `EUR`, `GEL`, `BYN`, `KZT`, `BTC`.
- **Amounts in arguments:** a decimal in the item's own currency, as a string (`"1234.56"`, `"0,5"`) or a number.
  Fiat allows up to 2 decimals, BTC up to 8. Payments and income must be > 0; wallets may be negative (debt).
- **Amounts in results:** `amountMinor` is an integer in minor units (cents; satoshi for BTC),
  `amount` is the same value as a decimal string, `usdMinor` is the value in **US cents** at today's rate
  (`null` if the rate is unknown). Forecast fields ending in `Minor` are USD cents.
- **Dates:** `YYYY-MM-DD`; months: `YYYY-MM`. "Today" is the server's local date.
- **Tags:** one tag per item, a leading `#` is removed (`"#rent"` → `"rent"`).
- **Categories (payments):** pass either `category` (a name; created if it does not exist) or `categoryId`, not both.
- **Paid payments** are kept but drop out of the forecast. Unpaid payments from earlier months are counted as
  overdue in the current month.
- **Income sources** are monthly amounts; in `withIncome` mode they are added to every month **from next month**
  (the current month's income is assumed to be in the wallets already).
- **Partial updates:** `update_*` tools change only the given fields. Changing `currency` without `amount`
  keeps the number (e.g. 800 EUR → 800 USD).

## Tools

### Forecast and rates

| Tool | Arguments | Returns |
|---|---|---|
| `get_forecast` | `year?` (int, default current year; future years are clamped to the current one), `withIncome?` (bool, default `false`) | Summary lines (balance, monthly income, "Not enough money from … — short by …" or "All planned payments are covered.", missing rates) + JSON `ForecastResponse`: `today`, `year`, `currentYear`, `withIncome`, `balanceUsdMinor`, `walletCount`, `monthlyIncomeUsdMinor`, `incomeSourcesEnabled`, `incomeSourcesTotal`, `missingCurrencies`, `rows[]`, `shortfall` |
| `get_rates` | — | JSON `{ rates, fetchedAt, refreshFailed }`, rates as "1 USD = x" |

Each forecast row: `month`, `kind` (`past` / `current` / `future`), `plannedMinor`, `paidMinor`, `unpaidMinor`,
`unpaidCount`, `overdueMinor`, `overdueCount`, `toPayMinor`, `incomeMinor`, `beforeMinor`, `afterMinor`
(balance fields are `null` for past months). `shortfall` is `{ month, deficitMinor }` for the first month
whose `afterMinor` < 0, or `null`.

### Wallets

| Tool | Arguments | Returns |
|---|---|---|
| `list_wallets` | — | "Total balance: $… in N wallet(s)" + JSON `{ items[], totalUsdMinor, missingCurrencies, lastUpdatedAt, staleDays }` |
| `add_wallet` | `name`, `currency`, `amount`, `note?` | "Wallet added" + wallet |
| `update_wallet` | `id`, `name?`, `currency?`, `amount?`, `note?` (`null` clears it) | "Wallet updated" + wallet |
| `delete_wallet` | `id` | "Wallet N deleted" |

Wallet: `id`, `name`, `currency`, `amountMinor`, `amount`, `usdMinor`, `note`, `createdAt`, `updatedAt`.

### Income sources

| Tool | Arguments | Returns |
|---|---|---|
| `list_income_sources` | — | JSON `{ items[], totalEnabledUsdMinor, missingCurrencies }` |
| `add_income_source` | `name`, `amount` (per month), `currency?` (default `USD`), `tag`, `description?`, `enabled?` (default `true`) | "Income source added" + source |
| `update_income_source` | `id` + any of the fields above; `enabled: false` excludes it from the forecast | "Income source updated" + source |
| `delete_income_source` | `id` | "Income source N deleted" |

Income source: `id`, `name`, `currency`, `amountMinor`, `amount`, `usdMinor`, `tag`, `description`, `enabled`.

### Payments

| Tool | Arguments | Returns |
|---|---|---|
| `list_payments` | `month?` (`YYYY-MM`), `categoryId?`, `tag?`, `status?` (`paid` / `unpaid`) | "N payment(s)" + JSON `{ items[] }` sorted by date |
| `add_payments` | `payments[]` (1–500), each: `amount`, `currency?` (default `USD`), `dueDate`, `category` **or** `categoryId`, `tag`, `description?`, `paid?` (default `false`) | "N payment(s) added" + JSON `{ items[] }`. One transaction: if any item is invalid, nothing is saved |
| `update_payment` | `id` + any of `amount`, `currency`, `dueDate`, `category` / `categoryId`, `tag`, `description`, `paid` | "Payment updated" + payment |
| `delete_payment` | `id` | "Payment N deleted" |
| `copy_payment_forward` | `id`, `months` (1–36) | "N copies added" + JSON `{ items[] }`; copies get the same day (clamped to month end) and `paid: false` |

Payment: `id`, `amountMinor`, `amount`, `currency`, `usdMinor`, `dueDate`, `categoryId`, `category`, `tag`,
`description`, `paid`, `overdue` (unpaid and dated before the current month).

### Categories and tags

| Tool | Arguments | Returns |
|---|---|---|
| `list_categories` | — | JSON `{ categories: [{ id, name, paymentCount }], tags: [...] }` |
| `delete_category` | `id` | "Category N deleted"; fails if the category still has payments |

## Errors

Errors never throw at the protocol level; they come back as a tool result with `isError: true`.

Arguments that do not match a tool's input schema (wrong type, unknown currency) are rejected by the MCP SDK
before the tool runs, e.g.
`Input validation error: Invalid arguments for tool add_wallet: currency: Invalid option: expected one of "USD"|"EUR"|…`.

Business errors from the services have this text:

```
Error (<code>): <message>
- <field>: <detail>
```

| Code | When |
|---|---|
| `validation_error` | bad amount, date, tag, missing category, too many decimals, etc. In `add_payments` the message starts with `Payment #N:` |
| `not_found` | the `id` does not exist, e.g. `Payment 999 not found` |
| `conflict` | deleting a category that still has payments |
| — (`Internal error`) | unexpected server error; details are only in the server log |

## Examples

Add a payment schedule in one call (all or nothing):

```json
{
  "tool": "add_payments",
  "arguments": {
    "payments": [
      { "amount": "800", "dueDate": "2027-01-01", "category": "Rent", "tag": "rent" },
      { "amount": "1700", "currency": "GEL", "dueDate": "2027-03-01", "category": "Education", "tag": "son", "description": "School" }
    ]
  }
}
```

Mark a payment as paid:

```json
{ "tool": "update_payment", "arguments": { "id": 42, "paid": true } }
```

Add a BTC wallet:

```json
{ "tool": "add_wallet", "arguments": { "name": "Cold wallet", "currency": "BTC", "amount": "0.01234567" } }
```

Ask whether income covers the plan:

```json
{ "tool": "get_forecast", "arguments": { "withIncome": true } }
```

Typical answer text:

```
Balance: $25,682.30 · monthly income: $1,500.00 (counted)
Not enough money from Sep 2027 — short by $1,391.28
```

## Auth

**Local (anonymous mode, `AUTH_ENABLED` unset).** No token or login, by design:

- Next.js listens on `127.0.0.1` only (`next dev -H 127.0.0.1`), so nothing on the network can reach the endpoint.
- `src/proxy.ts` guards `/api/*`, including `/api/mcp`: the `Host` header must be a loopback name
  (blocks DNS rebinding), a cross-site `Origin` is rejected (blocks CSRF from web pages), and request bodies
  must be `application/json`.

**Deployed (auth mode, `AUTH_ENABLED=1` in the Docker image).** `/api/mcp` requires
`Authorization: Bearer <MCP_TOKEN>` (admin token from the Dokploy environment, compared in constant time).
Without it the endpoint answers `401` with `WWW-Authenticate: Bearer`. The Google sign-in used by the web UI is
not used for MCP. The same token also works for the REST API (`/api/*`), which otherwise needs a Google session
with an allowed email. The `Origin` and JSON checks stay on in both modes.

Rotate the token by changing `MCP_TOKEN` in Dokploy, redeploying and updating the `--header` in Claude Code.

## Versioning and compatibility

- Server name `mybalance`, version `1.0.0` (`src/server/mcp.ts`).
- Tool names and argument names are the contract; the e2e test `e2e/mcp.spec.ts` checks the tool list,
  `add_payments`, `get_forecast` and error results.
- When adding or changing a tool, update this document and its entry in `docs/INDEX.md`.
