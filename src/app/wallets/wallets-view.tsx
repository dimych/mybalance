"use client";

import { useQuery } from "@tanstack/react-query";
import { LoadError, Loading } from "@/components/form-bits";
import { Alert, Card } from "@/components/ui";
import { formatMoney } from "@/lib/money";
import { queries } from "@/client/queries";
import { IncomeForm, IncomeRow, WalletForm, WalletRow } from "./wallet-forms";

const STALE_AFTER_DAYS = 7;

export function WalletsView() {
  const wallets = useQuery(queries.wallets());
  const income = useQuery(queries.income());
  const rates = useQuery(queries.rates());

  if (wallets.error || income.error) return <LoadError error={wallets.error ?? income.error} />;
  if (!wallets.data || !income.data) return <Loading />;

  const missing = [...new Set([...wallets.data.missingCurrencies, ...income.data.missingCurrencies])];
  const staleDays = wallets.data.staleDays;

  return (
    <div className="flex flex-col gap-6">
      {rates.data && <RatesNote fetchedAt={rates.data.fetchedAt} refreshFailed={rates.data.refreshFailed} />}
      {missing.length > 0 && (
        <Alert tone="orange">No exchange rate for {missing.join(", ")} — those amounts are not counted.</Alert>
      )}

      <Card
        title="Wallets"
        actions={
          <div className="text-right">
            <div className="text-xs text-zinc-500">Total balance</div>
            <div data-testid="wallets-total" className="num text-xl font-semibold">
              {formatMoney(wallets.data.totalUsdMinor)}
            </div>
          </div>
        }
      >
        {staleDays !== null && staleDays > STALE_AFTER_DAYS && (
          <Alert tone="orange" className="mb-4">
            Balances were last updated {staleDays} days ago — update them so the forecast stays honest.
          </Alert>
        )}
        <div className="flex flex-col divide-y divide-zinc-100 dark:divide-zinc-800">
          {wallets.data.items.map((w) => (
            <WalletRow key={w.id} wallet={w} />
          ))}
          {wallets.data.items.length === 0 && (
            <p className="py-3 text-sm text-zinc-500">No wallets yet. Add your first one below.</p>
          )}
        </div>
        <div className="mt-4 border-t border-zinc-100 pt-4 dark:border-zinc-800">
          <WalletForm />
        </div>
      </Card>

      <Card
        title="Monthly income"
        actions={
          <div className="text-right">
            <div className="text-xs text-zinc-500">Per month (enabled)</div>
            <div data-testid="income-total" className="num text-xl font-semibold">
              {formatMoney(income.data.totalEnabledUsdMinor)}
            </div>
          </div>
        }
      >
        <p className="mb-4 text-sm text-zinc-500">
          Regular income you expect every month. In the forecast&apos;s &ldquo;With income&rdquo; mode it is added to
          every month starting next month. Untick a source to see what happens without it.
        </p>
        <div className="flex flex-col divide-y divide-zinc-100 dark:divide-zinc-800">
          {income.data.items.map((s) => (
            <IncomeRow key={s.id} source={s} />
          ))}
          {income.data.items.length === 0 && <p className="py-3 text-sm text-zinc-500">No income sources yet.</p>}
        </div>
        <div className="mt-4 border-t border-zinc-100 pt-4 dark:border-zinc-800">
          <IncomeForm />
        </div>
      </Card>
    </div>
  );
}

function RatesNote({ fetchedAt, refreshFailed }: { fetchedAt: string | null; refreshFailed: boolean }) {
  if (!fetchedAt) {
    return <Alert tone="orange">Exchange rates are not loaded yet — only USD amounts can be counted.</Alert>;
  }
  return (
    <p className="text-xs text-zinc-500">
      Exchange rates from open.er-api.com and CoinGecko, updated {new Date(fetchedAt).toLocaleString("en-GB")}
      {refreshFailed && " (refresh failed — using the last saved rates)"}.
    </p>
  );
}
