/** The only currencies the app works with. Order = order in dropdowns. */
export const CURRENCIES = ["USD", "EUR", "GEL", "BYN", "KZT", "BTC"] as const;
export type Currency = (typeof CURRENCIES)[number];

/** Digits after the decimal point; amounts are stored as integers in these minor units. */
const DECIMALS: Record<Currency, number> = { USD: 2, EUR: 2, GEL: 2, BYN: 2, KZT: 2, BTC: 8 };

export const CURRENCY_LABELS: Record<Currency, string> = {
  USD: "USD — US dollar",
  EUR: "EUR — Euro",
  GEL: "GEL — Georgian lari",
  BYN: "BYN — Belarusian ruble",
  KZT: "KZT — Kazakhstani tenge",
  BTC: "BTC — Bitcoin",
};

export function isCurrency(code: string): code is Currency {
  return (CURRENCIES as readonly string[]).includes(code);
}

export function currencyDecimals(code: string): number {
  return isCurrency(code) ? DECIMALS[code] : 2;
}
