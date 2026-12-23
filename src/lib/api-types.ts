/**
 * JSON shapes of the REST API (/api/*). Shared by the server (services, route handlers, MCP)
 * and the browser (TanStack Query). Types only — no runtime code.
 *
 * Money: `amountMinor` is an integer in the currency's minor units (cents; satoshi for BTC),
 * `amount` is the same value as a decimal string ("1234.50", "0.1"),
 * `usdMinor` is the value converted to US cents at today's rate (null if the rate is unknown).
 */
import type { ForecastRow } from "./forecast";

export type ApiErrorBody = {
  error: { code: string; message: string; issues?: { path: string; message: string }[] };
};

export type WalletDto = {
  id: number;
  name: string;
  currency: string;
  amountMinor: number;
  amount: string;
  usdMinor: number | null;
  note: string | null;
  createdAt: string;
  updatedAt: string;
};

export type WalletsResponse = {
  items: WalletDto[];
  totalUsdMinor: number;
  missingCurrencies: string[];
  lastUpdatedAt: string | null;
  /** Days since the most recent wallet update. */
  staleDays: number | null;
};

export type IncomeSourceDto = {
  id: number;
  name: string;
  currency: string;
  amountMinor: number;
  amount: string;
  usdMinor: number | null;
  tag: string;
  description: string | null;
  enabled: boolean;
};

export type IncomeSourcesResponse = {
  items: IncomeSourceDto[];
  /** Sum of enabled sources, USD cents per month. */
  totalEnabledUsdMinor: number;
  missingCurrencies: string[];
};

export type PaymentDto = {
  id: number;
  amountMinor: number;
  amount: string;
  currency: string;
  usdMinor: number | null;
  /** "YYYY-MM-DD" */
  dueDate: string;
  categoryId: number;
  category: string;
  tag: string;
  description: string | null;
  paid: boolean;
  /** Unpaid and dated before the current month. */
  overdue: boolean;
};

export type PaymentsResponse = { items: PaymentDto[] };

export type CategoryDto = { id: number; name: string; paymentCount: number };

export type RatesDto = {
  /** "1 USD = rates[code] code" */
  rates: Record<string, number> | null;
  fetchedAt: string | null;
  refreshFailed: boolean;
};

export type ForecastResponse = {
  today: string;
  year: number;
  currentYear: number;
  withIncome: boolean;
  balanceUsdMinor: number;
  walletCount: number;
  monthlyIncomeUsdMinor: number;
  incomeSourcesEnabled: number;
  incomeSourcesTotal: number;
  missingCurrencies: string[];
  rows: ForecastRow[];
  shortfall: { month: string; deficitMinor: number } | null;
};
