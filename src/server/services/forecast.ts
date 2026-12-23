import "server-only";
import * as z from "zod";
import type { ForecastResponse } from "@/lib/api-types";
import { toIsoDate } from "@/lib/dates";
import { buildForecast, type ForecastPayment } from "@/lib/forecast";
import { toUsdMinor } from "@/lib/money";
import { parseInput } from "./errors";
import { listIncomeSources } from "./income";
import { selectPayments } from "./payments";
import { getRates } from "./rates";
import { listWallets } from "./wallets";

const querySchema = z.object({
  /** Defaults to the current year; future years are clamped to the current one. */
  year: z.coerce.number().int().min(2000).max(9999).optional(),
  withIncome: z
    .union([z.boolean(), z.string()])
    .transform((v) => v === true || v === "1" || v === "true")
    .default(false),
});

export type ForecastQuery = z.input<typeof querySchema>;

export async function getForecast(query: ForecastQuery = {}, today = toIsoDate(new Date())): Promise<ForecastResponse> {
  const q = parseInput(querySchema, query);
  const currentYear = Number(today.slice(0, 4));
  const year = q.year === undefined || q.year > currentYear ? currentYear : q.year;

  const [walletsRes, incomeRes, paymentRows, { rates }] = await Promise.all([
    listWallets(),
    listIncomeSources(),
    selectPayments(),
    getRates(),
  ]);

  const missing = new Set([...walletsRes.missingCurrencies, ...incomeRes.missingCurrencies]);
  const forecastPayments: ForecastPayment[] = [];
  for (const p of paymentRows) {
    const usd = toUsdMinor(p.amountMinor, p.currency, rates);
    if (usd === null) missing.add(p.currency);
    else forecastPayments.push({ dueDate: p.dueDate, amountUsdMinor: usd, paid: p.paid });
  }

  const forecast = buildForecast({
    today,
    year,
    payments: forecastPayments,
    balanceUsdMinor: walletsRes.totalUsdMinor,
    monthlyIncomeUsdMinor: incomeRes.totalEnabledUsdMinor,
    withIncome: q.withIncome,
  });

  return {
    today,
    year,
    currentYear,
    withIncome: q.withIncome,
    balanceUsdMinor: walletsRes.totalUsdMinor,
    walletCount: walletsRes.items.length,
    monthlyIncomeUsdMinor: incomeRes.totalEnabledUsdMinor,
    incomeSourcesEnabled: incomeRes.items.filter((s) => s.enabled).length,
    incomeSourcesTotal: incomeRes.items.length,
    missingCurrencies: [...missing],
    rows: forecast.rows,
    shortfall: forecast.shortfall,
  };
}
