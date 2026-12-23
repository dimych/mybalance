import "server-only";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { exchangeRates } from "@/db/schema";
import { CURRENCIES } from "@/lib/currencies";
import type { RatesDto } from "@/lib/api-types";
import type { Rates } from "@/lib/money";

/** Fiat rates (EUR, GEL, BYN, KZT). Does not have BTC. */
const FIAT_URL = "https://open.er-api.com/v6/latest/USD";
/** BTC price in USD. */
const BTC_URL = "https://api.coingecko.com/api/v3/simple/price?ids=bitcoin&vs_currencies=usd";
const MAX_AGE_MS = 24 * 60 * 60 * 1000;

export type RatesSnapshot = {
  rates: Rates | null;
  fetchedAt: Date | null;
  /** True when a refresh was due but at least one source failed. */
  refreshFailed: boolean;
};

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url, { signal: AbortSignal.timeout(5000), cache: "no-store" });
  if (!res.ok) throw new Error(`${url} responded ${res.status}`);
  return (await res.json()) as T;
}

async function fetchFiat(): Promise<Rates> {
  const body = await getJson<{ result?: string; rates?: Rates }>(FIAT_URL);
  if (body.result !== "success" || !body.rates) throw new Error("Fiat rates API returned no rates");
  const rates: Rates = {};
  for (const code of CURRENCIES) {
    if (code !== "BTC" && body.rates[code]) rates[code] = body.rates[code];
  }
  return rates;
}

async function fetchBtc(): Promise<Rates> {
  const body = await getJson<{ bitcoin?: { usd?: number } }>(BTC_URL);
  const usdPerBtc = body.bitcoin?.usd;
  if (!usdPerBtc || usdPerBtc <= 0) throw new Error("BTC price API returned no price");
  // Stored as "1 USD = x BTC", like every other rate.
  return { BTC: 1 / usdPerBtc };
}

/**
 * USD-based rates for the supported currencies, refreshed at most once per 24h.
 * If a source fails, its last stored rates are kept.
 */
export async function getRates(): Promise<RatesSnapshot> {
  const [stored] = await db.select().from(exchangeRates).where(eq(exchangeRates.base, "USD"));
  const isFresh =
    stored &&
    Date.now() - stored.fetchedAt.getTime() < MAX_AGE_MS &&
    CURRENCIES.every((code) => stored.rates[code]); // e.g. BTC added later -> refresh now
  if (isFresh || process.env.RATES_OFFLINE === "1") {
    return { rates: stored?.rates ?? null, fetchedAt: stored?.fetchedAt ?? null, refreshFailed: false };
  }

  const [fiat, btc] = await Promise.allSettled([fetchFiat(), fetchBtc()]);
  for (const r of [fiat, btc]) {
    if (r.status === "rejected") console.error("[rates] refresh failed:", r.reason);
  }
  if (fiat.status === "rejected" && btc.status === "rejected") {
    return { rates: stored?.rates ?? null, fetchedAt: stored?.fetchedAt ?? null, refreshFailed: true };
  }

  const previous = Object.fromEntries(CURRENCIES.flatMap((c) => (stored?.rates[c] ? [[c, stored.rates[c]]] : [])));
  const rates: Rates = {
    ...previous,
    USD: 1,
    ...(fiat.status === "fulfilled" ? fiat.value : {}),
    ...(btc.status === "fulfilled" ? btc.value : {}),
  };
  const fetchedAt = new Date();
  await db
    .insert(exchangeRates)
    .values({ base: "USD", rates, fetchedAt })
    .onConflictDoUpdate({ target: exchangeRates.base, set: { rates, fetchedAt } });
  return { rates, fetchedAt, refreshFailed: fiat.status === "rejected" || btc.status === "rejected" };
}

export function toRatesDto(snap: RatesSnapshot): RatesDto {
  return { rates: snap.rates, fetchedAt: snap.fetchedAt?.toISOString() ?? null, refreshFailed: snap.refreshFailed };
}
