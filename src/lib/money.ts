import { currencyDecimals } from "./currencies";

/**
 * Parses user input like "1 234,56", "1,234.56", "-50", "0.00012345" into minor units
 * with `decimals` digits (2 for cents, 8 for satoshi).
 */
export function parseAmountToMinor(input: string, decimals = 2): number | null {
  const cleaned = input.trim().replace(/[\s_]/g, "");
  if (!cleaned) return null;
  // A single "," with no "." is a decimal separator ("1,5", "0,123"), except when it looks
  // like a thousands separator ("1,000"). Otherwise commas are thousands separators.
  let normalized = cleaned;
  const commaDecimal = /^-?(\d+),(\d+)$/.exec(cleaned);
  if (commaDecimal && (commaDecimal[2].length !== 3 || /^-?0$/.test(commaDecimal[1]))) {
    normalized = cleaned.replace(",", ".");
  }
  normalized = normalized.replace(/,/g, "");
  if (!new RegExp(`^-?\\d+(\\.\\d{1,${decimals}})?$`).test(normalized)) return null;
  const negative = normalized.startsWith("-");
  const [whole, frac = ""] = normalized.replace("-", "").split(".");
  const minor = Number(whole) * 10 ** decimals + Number(frac.padEnd(decimals, "0") || "0");
  if (!Number.isSafeInteger(minor)) return null;
  return negative ? -minor : minor;
}

/** Minor units -> plain decimal string for form inputs (1234_50 -> "1234.50"). */
export function minorToInput(minor: number, decimals = 2): string {
  const sign = minor < 0 ? "-" : "";
  const abs = Math.abs(minor);
  const base = 10 ** decimals;
  const frac = String(abs % base).padStart(decimals, "0");
  // Long fractions (BTC) are trimmed: 0.50000000 -> 0.5
  const shownFrac = decimals > 2 ? frac.replace(/0+$/, "").padEnd(2, "0") : frac;
  return `${sign}${Math.floor(abs / base)}.${shownFrac}`;
}

const formatters = new Map<string, Intl.NumberFormat>();

export function formatMoney(minor: number, currency = "USD"): string {
  const decimals = currencyDecimals(currency);
  let f = formatters.get(currency);
  if (!f) {
    f =
      currency === "BTC"
        ? new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 8 })
        : new Intl.NumberFormat("en-US", { style: "currency", currency });
    formatters.set(currency, f);
  }
  const text = f.format(minor / 10 ** decimals);
  return currency === "BTC" ? `₿${text}` : text;
}

export type Rates = Record<string, number>;

/**
 * Converts minor units of `currency` into USD cents.
 * `rates` are "1 USD = rates[code] code". Returns null when the rate is unknown.
 */
export function toUsdMinor(minor: number, currency: string, rates: Rates | null): number | null {
  if (currency === "USD") return minor;
  const rate = rates?.[currency];
  if (!rate || rate <= 0) return null;
  const amount = minor / 10 ** currencyDecimals(currency);
  return Math.round((amount / rate) * 100);
}
