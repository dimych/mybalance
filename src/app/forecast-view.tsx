"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { LoadError, Loading } from "@/components/form-bits";
import { Alert, Card, PageTitle } from "@/components/ui";
import type { ForecastResponse } from "@/lib/api-types";
import { formatMonth } from "@/lib/dates";
import type { ForecastRow } from "@/lib/forecast";
import { formatMoney } from "@/lib/money";
import { queries } from "@/client/queries";

function href(year: number, withIncome: boolean, currentYear: number) {
  const params = new URLSearchParams();
  if (year !== currentYear) params.set("year", String(year));
  if (withIncome) params.set("income", "1");
  const qs = params.toString();
  return qs ? `/?${qs}` : "/";
}

export function ForecastView() {
  const sp = useSearchParams();
  const requestedYear = Number(sp.get("year"));
  const year = Number.isInteger(requestedYear) && requestedYear >= 2000 ? requestedYear : undefined;
  const withIncome = sp.get("income") === "1";
  const forecast = useQuery(queries.forecast(year, withIncome));

  if (forecast.error) return <Shell><LoadError error={forecast.error} /></Shell>;
  if (!forecast.data) return <Shell><Loading /></Shell>;
  return <ForecastContent f={forecast.data} />;
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <>
      <PageTitle>Forecast</PageTitle>
      {children}
    </>
  );
}

function ForecastContent({ f }: { f: ForecastResponse }) {
  const { year, currentYear, withIncome } = f;
  const isCurrentYear = year === currentYear;

  return (
    <>
      <PageTitle
        actions={
          <div className="flex flex-wrap items-center gap-3">
            <nav aria-label="Year" className="flex items-center gap-1 rounded-lg border border-zinc-200 bg-white p-1 dark:border-zinc-800 dark:bg-zinc-900">
              <Link
                href={href(year - 1, withIncome, currentYear)}
                aria-label="Previous year"
                className="rounded px-2 py-1 text-sm hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                ◀
              </Link>
              <span data-testid="year" className="num px-2 text-sm font-semibold">
                {year}
              </span>
              {isCurrentYear ? (
                <span aria-hidden className="px-2 py-1 text-sm text-zinc-300 dark:text-zinc-700">
                  ▶
                </span>
              ) : (
                <Link
                  href={href(year + 1, withIncome, currentYear)}
                  aria-label="Next year"
                  className="rounded px-2 py-1 text-sm hover:bg-zinc-100 dark:hover:bg-zinc-800"
                >
                  ▶
                </Link>
              )}
            </nav>
            <nav aria-label="Mode" className="flex rounded-lg border border-zinc-200 bg-white p-1 text-sm dark:border-zinc-800 dark:bg-zinc-900">
              {[
                { label: "Without income", value: false },
                { label: "With income", value: true },
              ].map((m) => (
                <Link
                  key={m.label}
                  href={href(year, m.value, currentYear)}
                  aria-current={withIncome === m.value ? "page" : undefined}
                  className={`rounded px-3 py-1 ${
                    withIncome === m.value
                      ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
                      : "text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
                  }`}
                >
                  {m.label}
                </Link>
              ))}
            </nav>
          </div>
        }
      >
        Forecast
      </PageTitle>

      <div className="mb-6 grid gap-4 sm:grid-cols-2">
        <Card>
          <div className="text-xs text-zinc-500">Current balance</div>
          <div data-testid="balance" className="num text-2xl font-semibold">
            {formatMoney(f.balanceUsdMinor)}
          </div>
          <Link href="/wallets" className="text-xs text-zinc-500 underline-offset-2 hover:underline">
            {f.walletCount} wallet{f.walletCount === 1 ? "" : "s"} · update balances
          </Link>
        </Card>
        <Card>
          <div className="text-xs text-zinc-500">Monthly income {withIncome ? "(counted from next month)" : "(not counted)"}</div>
          <div className={`num text-2xl font-semibold ${withIncome ? "" : "text-zinc-400"}`}>
            {formatMoney(f.monthlyIncomeUsdMinor)}
          </div>
          <Link href="/wallets" className="text-xs text-zinc-500 underline-offset-2 hover:underline">
            {f.incomeSourcesEnabled} of {f.incomeSourcesTotal} sources enabled
          </Link>
        </Card>
      </div>

      <div className="mb-4 flex flex-col gap-3">
        {f.missingCurrencies.length > 0 && (
          <Alert tone="orange">No exchange rate for {f.missingCurrencies.join(", ")} — those amounts are not counted.</Alert>
        )}
        {isCurrentYear &&
          (f.shortfall ? (
            <Alert tone="red" data-testid="shortfall">
              <strong>Not enough money from {formatMonth(f.shortfall.month)}</strong> — short by{" "}
              <span className="num">{formatMoney(f.shortfall.deficitMinor)}</span>
              {withIncome ? " even with income." : `.${withIncomeHint(f.incomeSourcesTotal)}`}
            </Alert>
          ) : (
            <Alert tone="green" data-testid="covered">
              All planned payments are covered{withIncome ? " (with income)" : " by the current balance"}.
            </Alert>
          ))}
        {!isCurrentYear && (
          <Alert tone="zinc">
            {year} is in the past — balance history is not kept, so only planned and paid amounts are shown.
          </Alert>
        )}
      </div>

      <ForecastTable rows={f.rows} withIncome={withIncome} showBalance={isCurrentYear} />
    </>
  );
}

function withIncomeHint(incomeSources: number) {
  return incomeSources > 0 ? " Switch to “With income” to see if income covers it." : "";
}

function ForecastTable({ rows, withIncome, showBalance }: { rows: ForecastRow[]; withIncome: boolean; showBalance: boolean }) {
  const th = "px-4 py-2.5 text-xs font-medium uppercase tracking-wide text-zinc-500";
  return (
    <div className="overflow-x-auto rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
      <table className="w-full text-sm" data-testid="forecast-table">
        <thead className="border-b border-zinc-200 dark:border-zinc-800">
          <tr>
            <th className={`${th} text-left`}>Month</th>
            <th className={`${th} text-right`}>To pay</th>
            <th className={`${th} text-right`}>Unpaid</th>
            {withIncome && showBalance && <th className={`${th} text-right`}>Income</th>}
            {showBalance && <th className={`${th} text-right`}>Balance before</th>}
            {showBalance && <th className={`${th} text-right`}>Balance after</th>}
          </tr>
        </thead>
        <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
          {rows.map((r) => (
            <Row key={r.month} r={r} withIncome={withIncome} showBalance={showBalance} />
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Row({ r, withIncome, showBalance }: { r: ForecastRow; withIncome: boolean; showBalance: boolean }) {
  const negative = r.afterMinor !== null && r.afterMinor < 0;
  const rowCls = negative
    ? "bg-red-50 text-red-900 dark:bg-red-950/50 dark:text-red-200"
    : r.kind === "current"
      ? "bg-sky-50/60 dark:bg-sky-950/30"
      : r.kind === "past"
        ? "text-zinc-500"
        : "";
  const td = "num px-4 py-2.5 text-right";
  const dash = <span className="text-zinc-300 dark:text-zinc-700">—</span>;

  return (
    <tr data-testid={`row-${r.month}`} data-kind={r.kind} data-negative={negative || undefined} className={rowCls}>
      <td className="px-4 py-2.5">
        <Link href={`/payments?month=${r.month}`} className="font-medium underline-offset-2 hover:underline">
          {formatMonth(r.month)}
        </Link>
        {r.kind === "current" && (
          <span className="ml-2 rounded bg-sky-100 px-1.5 py-0.5 text-xs font-medium text-sky-800 dark:bg-sky-900 dark:text-sky-200">
            now
          </span>
        )}
      </td>
      <td className={td} data-testid="to-pay">
        {r.kind === "past" ? (
          <>
            {formatMoney(r.plannedMinor)}
            {r.paidMinor > 0 && r.unpaidMinor > 0 && (
              <div className="text-xs">paid {formatMoney(r.paidMinor)}</div>
            )}
          </>
        ) : (
          <>
            {formatMoney(r.toPayMinor ?? 0)}
            {r.overdueMinor > 0 && (
              <div className="text-xs font-medium text-amber-600 dark:text-amber-400" data-testid="overdue">
                incl. {formatMoney(r.overdueMinor)} overdue ({r.overdueCount})
              </div>
            )}
            {r.paidMinor > 0 && <div className="text-xs text-zinc-500">already paid {formatMoney(r.paidMinor)}</div>}
          </>
        )}
      </td>
      <td className={td}>
        {r.unpaidCount > 0 ? (
          <span className={r.kind === "past" ? "font-medium text-amber-600 dark:text-amber-400" : ""}>
            {r.unpaidCount} · {formatMoney(r.unpaidMinor)}
          </span>
        ) : (
          dash
        )}
      </td>
      {withIncome && showBalance && (
        <td className={`${td} text-emerald-700 dark:text-emerald-400`}>
          {r.incomeMinor === null ? dash : `+${formatMoney(r.incomeMinor)}`}
        </td>
      )}
      {showBalance && <td className={td}>{r.beforeMinor === null ? dash : formatMoney(r.beforeMinor)}</td>}
      {showBalance && (
        <td className={`${td} font-semibold`} data-testid="after">
          {r.afterMinor === null ? dash : formatMoney(r.afterMinor)}
        </td>
      )}
    </tr>
  );
}
