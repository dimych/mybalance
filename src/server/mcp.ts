import "server-only";
import { createMcpHandler, McpServer } from "@modelcontextprotocol/server";
import * as z from "zod";
import { CURRENCIES } from "@/lib/currencies";
import { formatMonth } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { deleteCategory, listCategories, listTags } from "./services/categories";
import { AppError } from "./services/errors";
import { getForecast } from "./services/forecast";
import {
  createIncomeSource,
  deleteIncomeSource,
  listIncomeSources,
  updateIncomeSource,
} from "./services/income";
import {
  copyPaymentForward,
  createPayments,
  deletePayment,
  listPayments,
  updatePayment,
} from "./services/payments";
import { getRates, toRatesDto } from "./services/rates";
import { createWallet, deleteWallet, listWallets, updateWallet } from "./services/wallets";

/**
 * MCP tools are thin adapters over the same services as the REST API, so they get the same
 * validation. The schemas below only describe the input for the model; services validate it.
 */

const amount = z
  .union([z.string(), z.number()])
  .describe('Decimal amount in the given currency, e.g. "1234.56" or "0.015" for BTC');
const currency = z.enum(CURRENCIES).describe("Currency code");
const id = z.number().int().positive();
const date = z.string().describe("Date YYYY-MM-DD");

type ToolResult = { content: { type: "text"; text: string }[]; isError?: boolean };

function ok(data: unknown, summary?: string): ToolResult {
  const json = data === undefined ? "" : JSON.stringify(data, null, 2);
  return { content: [{ type: "text", text: summary ? `${summary}\n\n${json}`.trim() : json || "OK" }] };
}

async function run(fn: () => Promise<ToolResult>): Promise<ToolResult> {
  try {
    return await fn();
  } catch (err) {
    if (err instanceof AppError) {
      const details = err.issues?.map((i) => `- ${i.path || "input"}: ${i.message}`).join("\n");
      return { content: [{ type: "text", text: `Error (${err.code}): ${err.message}${details ? `\n${details}` : ""}` }], isError: true };
    }
    console.error("[mcp] unexpected error:", err);
    return { content: [{ type: "text", text: "Internal error" }], isError: true };
  }
}

const paymentFields = {
  amount,
  currency: currency.optional().describe("Currency code, default USD"),
  dueDate: date,
  category: z.string().optional().describe("Category name; created if it does not exist"),
  categoryId: id.optional().describe("Existing category id (instead of category name)"),
  tag: z.string().describe('One tag, e.g. "rent" (a leading # is removed)'),
  description: z.string().nullish(),
  paid: z.boolean().optional().describe("Already paid; paid payments are not counted in the forecast"),
};

function buildServer(): McpServer {
  const server = new McpServer(
    { name: "mybalance", version: "1.0.0" },
    {
      capabilities: { tools: {} },
      instructions:
        "Personal finance forecaster. Wallets hold the current balance (converted to USD). " +
        "Planned payments are one-off entries with a date; paid ones drop out of the forecast. " +
        "Income sources are monthly amounts added from next month in 'withIncome' mode. " +
        `Supported currencies: ${CURRENCIES.join(", ")}. Amounts are decimal strings in the item's currency.`,
    },
  );

  // ---------- forecast & balance ----------

  server.registerTool(
    "get_forecast",
    {
      title: "Get forecast",
      description:
        "Month-by-month forecast: to pay, income, balance before/after, and the first month money runs out. " +
        "Money values in rows are USD cents (…Minor).",
      inputSchema: z.object({
        year: z.number().int().optional().describe("Year to show; default current year"),
        withIncome: z.boolean().optional().describe("Add monthly income from next month; default false"),
      }),
    },
    async ({ year, withIncome }) =>
      run(async () => {
        const f = await getForecast({ year, withIncome: withIncome ?? false });
        const summary = [
          `Balance: ${formatMoney(f.balanceUsdMinor)} · monthly income: ${formatMoney(f.monthlyIncomeUsdMinor)} (${f.withIncome ? "counted" : "not counted"})`,
          f.shortfall
            ? `Not enough money from ${formatMonth(f.shortfall.month)} — short by ${formatMoney(f.shortfall.deficitMinor)}`
            : "All planned payments are covered.",
          f.missingCurrencies.length ? `No exchange rate for: ${f.missingCurrencies.join(", ")}` : "",
        ]
          .filter(Boolean)
          .join("\n");
        return ok(f, summary);
      }),
  );

  server.registerTool(
    "get_rates",
    { title: "Get exchange rates", description: "Current USD-based exchange rates (1 USD = x)." },
    async () => run(async () => ok(toRatesDto(await getRates()))),
  );

  // ---------- wallets ----------

  server.registerTool(
    "list_wallets",
    { title: "List wallets", description: "All wallets with USD values and the total balance (USD cents)." },
    async () =>
      run(async () => {
        const w = await listWallets();
        return ok(w, `Total balance: ${formatMoney(w.totalUsdMinor)} in ${w.items.length} wallet(s)`);
      }),
  );

  server.registerTool(
    "add_wallet",
    {
      title: "Add wallet",
      description: "Add a wallet (part of the current balance). Negative amounts are allowed (debt).",
      inputSchema: z.object({ name: z.string(), currency, amount, note: z.string().nullish() }),
    },
    async (args) => run(async () => ok(await createWallet(args), "Wallet added")),
  );

  server.registerTool(
    "update_wallet",
    {
      title: "Update wallet",
      description: "Change a wallet. Only the given fields change. Changing currency without amount keeps the number.",
      inputSchema: z.object({
        id,
        name: z.string().optional(),
        currency: currency.optional(),
        amount: amount.optional(),
        note: z.string().nullish(),
      }),
    },
    async ({ id: walletId, ...patch }) => run(async () => ok(await updateWallet(walletId, patch), "Wallet updated")),
  );

  server.registerTool(
    "delete_wallet",
    { title: "Delete wallet", description: "Delete a wallet.", inputSchema: z.object({ id }) },
    async ({ id: walletId }) =>
      run(async () => {
        await deleteWallet(walletId);
        return ok(undefined, `Wallet ${walletId} deleted`);
      }),
  );

  // ---------- income sources ----------

  server.registerTool(
    "list_income_sources",
    { title: "List income sources", description: "Monthly income sources and the enabled total (USD cents)." },
    async () => run(async () => ok(await listIncomeSources())),
  );

  server.registerTool(
    "add_income_source",
    {
      title: "Add income source",
      description: "Add a regular monthly income (e.g. salary).",
      inputSchema: z.object({
        name: z.string(),
        amount: amount.describe("Amount per month"),
        currency: currency.optional().describe("Default USD"),
        tag: z.string(),
        description: z.string().nullish(),
        enabled: z.boolean().optional().describe("Counted in the forecast; default true"),
      }),
    },
    async (args) => run(async () => ok(await createIncomeSource(args), "Income source added")),
  );

  server.registerTool(
    "update_income_source",
    {
      title: "Update income source",
      description: "Change an income source; set enabled=false to exclude it from the forecast.",
      inputSchema: z.object({
        id,
        name: z.string().optional(),
        amount: amount.optional(),
        currency: currency.optional(),
        tag: z.string().optional(),
        description: z.string().nullish(),
        enabled: z.boolean().optional(),
      }),
    },
    async ({ id: sourceId, ...patch }) =>
      run(async () => ok(await updateIncomeSource(sourceId, patch), "Income source updated")),
  );

  server.registerTool(
    "delete_income_source",
    { title: "Delete income source", description: "Delete an income source.", inputSchema: z.object({ id }) },
    async ({ id: sourceId }) =>
      run(async () => {
        await deleteIncomeSource(sourceId);
        return ok(undefined, `Income source ${sourceId} deleted`);
      }),
  );

  // ---------- payments ----------

  server.registerTool(
    "list_payments",
    {
      title: "List payments",
      description: "Planned payments, optionally filtered.",
      inputSchema: z.object({
        month: z.string().optional().describe("YYYY-MM"),
        categoryId: id.optional(),
        tag: z.string().optional(),
        status: z.enum(["paid", "unpaid"]).optional(),
      }),
    },
    async (filters) =>
      run(async () => {
        const res = await listPayments(filters);
        return ok(res, `${res.items.length} payment(s)`);
      }),
  );

  server.registerTool(
    "add_payments",
    {
      title: "Add payments",
      description:
        "Add one or more planned payments in one transaction (all or nothing). " +
        "Use for schedules: one entry per payment date.",
      inputSchema: z.object({ payments: z.array(z.object(paymentFields)).min(1) }),
    },
    async ({ payments }) =>
      run(async () => {
        const res = await createPayments(payments);
        return ok(res, `${res.items.length} payment(s) added`);
      }),
  );

  server.registerTool(
    "update_payment",
    {
      title: "Update payment",
      description: "Change a payment (e.g. paid=true). Only the given fields change.",
      inputSchema: z.object({
        id,
        amount: amount.optional(),
        currency: currency.optional(),
        dueDate: date.optional(),
        category: z.string().optional(),
        categoryId: id.optional(),
        tag: z.string().optional(),
        description: z.string().nullish(),
        paid: z.boolean().optional(),
      }),
    },
    async ({ id: paymentId, ...patch }) =>
      run(async () => ok(await updatePayment(paymentId, patch), "Payment updated")),
  );

  server.registerTool(
    "delete_payment",
    { title: "Delete payment", description: "Delete a payment.", inputSchema: z.object({ id }) },
    async ({ id: paymentId }) =>
      run(async () => {
        await deletePayment(paymentId);
        return ok(undefined, `Payment ${paymentId} deleted`);
      }),
  );

  server.registerTool(
    "copy_payment_forward",
    {
      title: "Copy payment forward",
      description: "Copy a payment into the next N months (same day, unpaid).",
      inputSchema: z.object({ id, months: z.number().int().min(1).max(36) }),
    },
    async ({ id: paymentId, months }) =>
      run(async () => {
        const res = await copyPaymentForward(paymentId, { months });
        return ok(res, `${res.items.length} copies added`);
      }),
  );

  // ---------- categories & tags ----------

  server.registerTool(
    "list_categories",
    { title: "List categories", description: "Payment categories with payment counts, and all tags in use." },
    async () => run(async () => ok({ categories: await listCategories(), tags: await listTags() })),
  );

  server.registerTool(
    "delete_category",
    {
      title: "Delete category",
      description: "Delete a category that has no payments.",
      inputSchema: z.object({ id }),
    },
    async ({ id: categoryId }) =>
      run(async () => {
        await deleteCategory(categoryId);
        return ok(undefined, `Category ${categoryId} deleted`);
      }),
  );

  return server;
}

/** Stateless Streamable HTTP handler: a fresh server per request. */
export const mcpHandler = createMcpHandler(buildServer);
