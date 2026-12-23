import * as z from "zod";
import { CURRENCIES, currencyDecimals } from "@/lib/currencies";
import { isValidIsoDate, isValidMonthKey } from "@/lib/dates";
import { parseAmountToMinor } from "@/lib/money";
import { AppError } from "./errors";

/** Field schemas shared by all services. Inputs come from JSON (REST, MCP) or UI forms. */

export const id = z.coerce.number().int().positive();

export const name = z.string().trim().min(1, "Name is required").max(100, "Name is too long");

export const currency = z.enum(CURRENCIES, {
  error: `Currency must be one of ${CURRENCIES.join(", ")}`,
});

/** "#rent" / "rent" -> "rent" */
export const tag = z
  .string()
  .trim()
  .transform((s) => s.replace(/^#+/, "").trim())
  .pipe(z.string().min(1, "Tag is required").max(50, "Tag is too long"));

/** Empty string, null and undefined all mean "no text". */
export const optionalText = z
  .string()
  .trim()
  .max(500, "Too long")
  .nullish()
  .transform((s) => (s ? s : null));

export const isoDate = z.string().refine(isValidIsoDate, { error: "Date must be a valid YYYY-MM-DD" });
export const monthKey = z.string().refine(isValidMonthKey, { error: "Month must be YYYY-MM" });

/** Decimal amount as a string ("1234.56", "0,5") or a JSON number. Converted to minor units later. */
export const amountInput = z
  .union([z.string(), z.number()], { error: "Amount is required" })
  .transform((v) => String(v).trim());

export const categoryName = z.string().trim().min(1, "Category is required").max(50, "Category name is too long");

/** Parses a decimal amount for `currencyCode` (2 decimals for fiat, 8 for BTC) into minor units. */
export function toMinor(amount: string, currencyCode: string, opts: { allowNegative: boolean }): number {
  const decimals = currencyDecimals(currencyCode);
  const minor = parseAmountToMinor(amount, decimals);
  if (minor === null) {
    const example = decimals > 2 ? "0.00125" : "1234.56";
    throw new AppError(400, "validation_error", `Enter an amount like ${example} (max ${decimals} decimals)`, [
      { path: "amount", message: "Invalid amount" },
    ]);
  }
  if (!opts.allowNegative && minor <= 0) {
    throw new AppError(400, "validation_error", "Amount must be greater than 0", [
      { path: "amount", message: "Must be greater than 0" },
    ]);
  }
  return minor;
}

/** Keeps the decimal value when only the currency changes (e.g. 8 -> 2 decimals). */
export function rescaleMinor(minor: number, from: string, to: string): number {
  const diff = currencyDecimals(to) - currencyDecimals(from);
  return diff === 0 ? minor : Math.round(minor * 10 ** diff);
}
