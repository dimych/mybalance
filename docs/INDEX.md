# Documentation Index

Machine-oriented map of this repository's documentation. Consumers are AI agents:
scan this file first, then open only the documents whose `answers`/`entities` match the task.
Maintained by `/in-docs-audit` (full rebuild) and `/in-docs-write` (incremental updates).

## Taxonomy
Core: architecture, diagram, service, api, runbook, adr, troubleshooting, guide, other
Project extensions:
- spec: product specification — agreed behaviour and rules of the app, plus the decisions behind them

## Domains
- mybalance: the whole app (Next.js UI, REST API, MCP server, PostgreSQL); developer guide in `README.md`, product rules in `docs/spec.md`, MCP reference in `docs/mcp.md`

## Documents

### API
#### docs/mcp.md
- summary: MCP server reference — connecting Claude Code, the 17 tools with arguments and results, data rules, errors, examples, and why there is no token
- system: mybalance
- answers: how to connect Claude Code (or another MCP client) to the MyBalance MCP server; which MCP tools exist, what arguments they take and what they return; how amounts, currencies, categories and dates must be passed to the tools; how tool errors look and when a bulk add is rolled back; why the MCP endpoint has no token and what protects it
- entities: mcp-server, forecast, wallets, payments, income-sources, categories, exchange-rates
- related: README.md, docs/spec.md

### Guides
#### README.md
- summary: Developer guide — local setup, architecture, REST endpoints, MCP connection and tools, tests, migrations, code layout
- system: mybalance
- answers: how to run the app and its database locally; how to run unit and e2e tests; which REST endpoints exist and what they accept; how to connect to the MCP server and which tools it has; where each layer of the code lives
- entities: forecast, wallets, payments, income-sources, rest-api, mcp-server, postgres
- related: docs/spec.md, docs/mcp.md

### Specs
#### docs/spec.md
- summary: Product rules — pages, forecast rolling balance with overdue/paid/income handling, currencies and rate sources, technical decisions
- system: mybalance
- answers: what the forecast table shows for past, current and future months; how overdue, paid payments and monthly income affect the forecast; which currencies are supported and where exchange rates come from; what fields wallets, payments and income sources have; which technical decisions were made and why
- entities: forecast, wallets, payments, income-sources, categories, currencies, exchange-rates
- related: README.md, docs/mcp.md
