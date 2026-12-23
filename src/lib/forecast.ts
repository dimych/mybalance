import { addMonths, monthKey, monthOf, type MonthKey } from "./dates";

export type ForecastPayment = {
  /** "YYYY-MM-DD" */
  dueDate: string;
  /** Already converted to USD minor units. */
  amountUsdMinor: number;
  paid: boolean;
};

export type ForecastInput = {
  /** Today in the local time zone, "YYYY-MM-DD". */
  today: string;
  /** Year to show. Must not be after the current year. */
  year: number;
  payments: ForecastPayment[];
  /** Sum of all wallets in USD minor units. */
  balanceUsdMinor: number;
  /** Sum of enabled monthly income sources in USD minor units. */
  monthlyIncomeUsdMinor: number;
  withIncome: boolean;
};

export type MonthKind = "past" | "current" | "future";

export type ForecastRow = {
  month: MonthKey;
  kind: MonthKind;
  /** All payments dated in this month (paid + unpaid). */
  plannedMinor: number;
  paidMinor: number;
  unpaidMinor: number;
  unpaidCount: number;
  /** Current month only: unpaid payments from all earlier months. */
  overdueMinor: number;
  overdueCount: number;
  /** What has to be paid from the balance in this month. Null for past months. */
  toPayMinor: number | null;
  /** Income added in this month. Null when not applicable. */
  incomeMinor: number | null;
  beforeMinor: number | null;
  afterMinor: number | null;
};

export type Forecast = {
  rows: ForecastRow[];
  /** First month where the balance goes below zero. */
  shortfall: { month: MonthKey; deficitMinor: number } | null;
};

type MonthAgg = { planned: number; paid: number; unpaid: number; unpaidCount: number };

export function buildForecast(input: ForecastInput): Forecast {
  const { today, year, payments, balanceUsdMinor, monthlyIncomeUsdMinor, withIncome } = input;
  const currentMonth = monthOf(today);
  const currentYear = Number(today.slice(0, 4));
  if (year > currentYear) throw new Error(`Year ${year} is in the future`);

  const byMonth = new Map<MonthKey, MonthAgg>();
  let overdueMinor = 0;
  let overdueCount = 0;
  let lastPaymentMonth: MonthKey | null = null;

  for (const p of payments) {
    const m = monthOf(p.dueDate);
    const agg = byMonth.get(m) ?? { planned: 0, paid: 0, unpaid: 0, unpaidCount: 0 };
    agg.planned += p.amountUsdMinor;
    if (p.paid) {
      agg.paid += p.amountUsdMinor;
    } else {
      agg.unpaid += p.amountUsdMinor;
      agg.unpaidCount += 1;
      if (m < currentMonth) {
        overdueMinor += p.amountUsdMinor;
        overdueCount += 1;
      }
    }
    byMonth.set(m, agg);
    if (!lastPaymentMonth || m > lastPaymentMonth) lastPaymentMonth = m;
  }

  const first = monthKey(year, 1);
  let last = monthKey(year, 12);
  if (year === currentYear && lastPaymentMonth && lastPaymentMonth > last) last = lastPaymentMonth;

  const rows: ForecastRow[] = [];
  let running = balanceUsdMinor;
  let shortfall: Forecast["shortfall"] = null;

  for (let m = first; m <= last; m = addMonths(m, 1)) {
    const agg = byMonth.get(m) ?? { planned: 0, paid: 0, unpaid: 0, unpaidCount: 0 };
    const kind: MonthKind = m < currentMonth ? "past" : m === currentMonth ? "current" : "future";
    const row: ForecastRow = {
      month: m,
      kind,
      plannedMinor: agg.planned,
      paidMinor: agg.paid,
      unpaidMinor: agg.unpaid,
      unpaidCount: agg.unpaidCount,
      overdueMinor: 0,
      overdueCount: 0,
      toPayMinor: null,
      incomeMinor: null,
      beforeMinor: null,
      afterMinor: null,
    };

    if (kind !== "past") {
      if (kind === "current") {
        row.overdueMinor = overdueMinor;
        row.overdueCount = overdueCount;
      }
      row.toPayMinor = agg.unpaid + row.overdueMinor;
      // Current month's income is assumed to be already in the wallets.
      if (withIncome && kind === "future") row.incomeMinor = monthlyIncomeUsdMinor;
      row.beforeMinor = running;
      running = running - row.toPayMinor + (row.incomeMinor ?? 0);
      row.afterMinor = running;
      if (!shortfall && running < 0) shortfall = { month: m, deficitMinor: -running };
    }

    rows.push(row);
  }

  return { rows, shortfall };
}
