# Documentation Index

Machine-oriented map of this repository's documentation. Consumers are AI agents:
scan this file first, then open only the documents whose `answers`/`entities` match the task.
Maintained by `/in-docs-audit` (full rebuild) and `/in-docs-write` (incremental updates).

## Taxonomy
Core: architecture, diagram, service, api, runbook, adr, troubleshooting, guide, other
Project extensions:
- spec: product specification — agreed behaviour and rules of the app, plus the decisions behind them

## Domains
- mybalance: the whole app (Next.js UI, REST API, MCP server, PostgreSQL); developer guide in `README.md`, product rules in `docs/spec.md`, MCP reference in `docs/mcp.md`, deploy runbook in `docs/deploy.md`

## Documents

### API
#### docs/mcp.md
- summary: MCP server reference — connecting Claude Code (local and deployed), the 17 tools with arguments and results, data rules, errors, examples, authorization
- system: mybalance
- answers: how to connect Claude Code (or another MCP client) to the MyBalance MCP server; which MCP tools exist, what arguments they take and what they return; how amounts, currencies, categories and dates must be passed to the tools; how tool errors look and when a bulk add is rolled back; how MCP is authorized locally (anonymous) and on the deployed app (admin bearer token)
- entities: mcp-server, forecast, wallets, payments, income-sources, categories, exchange-rates
- related: README.md, docs/spec.md, docs/deploy.md

### Guides
#### README.md
- summary: Developer guide — local setup, architecture, login modes, REST endpoints, MCP connection and tools, deploy pointer, tests, migrations, code layout
- system: mybalance
- answers: how to run the app and its database locally; how to run unit and e2e tests; which REST endpoints exist and what they accept; how to connect to the MCP server and which tools it has; where each layer of the code lives; how the app is deployed and how login works
- entities: forecast, wallets, payments, income-sources, rest-api, mcp-server, postgres
- related: docs/spec.md, docs/mcp.md, docs/deploy.md

### Runbooks
#### docs/deploy.md
- summary: Production deploy — push to main → tests → GHCR image → Dokploy webhook; one-time Dokploy/Google OAuth/GitHub setup, env vars, access management, rollback, troubleshooting
- system: mybalance
- answers: how a push to main gets deployed to Dokploy; how to set up Dokploy, GHCR and the deploy webhook the first time; how to create the Google OAuth client and which redirect URI to use; which environment variables the deployed app needs and what happens if one is missing; how to give a Gmail account access or take it away
- entities: dokploy, ghcr, github-actions, docker-image, google-oauth, better-auth, postgres, mcp-server
- related: README.md, docs/mcp.md, docs/spec.md

### Specs
#### docs/spec.md
- summary: Product rules — pages, forecast rolling balance with overdue/paid/income handling, currencies and rate sources, technical decisions
- system: mybalance
- answers: what the forecast table shows for past, current and future months; how overdue, paid payments and monthly income affect the forecast; which currencies are supported and where exchange rates come from; what fields wallets, payments and income sources have; which technical decisions were made and why
- entities: forecast, wallets, payments, income-sources, categories, currencies, exchange-rates
- related: README.md, docs/mcp.md, docs/deploy.md
