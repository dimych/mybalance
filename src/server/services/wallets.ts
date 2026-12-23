import "server-only";
import { asc, eq } from "drizzle-orm";
import * as z from "zod";
import { db } from "@/db";
import { wallets, type Wallet } from "@/db/schema";
import type { WalletDto, WalletsResponse } from "@/lib/api-types";
import { currencyDecimals } from "@/lib/currencies";
import { minorToInput, toUsdMinor, type Rates } from "@/lib/money";
import { notFound, parseInput } from "./errors";
import { getRates } from "./rates";
import { amountInput, currency, id as idSchema, name, optionalText, rescaleMinor, toMinor } from "./schemas";

const createSchema = z.object({ name, currency, amount: amountInput, note: optionalText });
const updateSchema = z.object({
  name: name.optional(),
  currency: currency.optional(),
  amount: amountInput.optional(),
  note: optionalText.optional(),
});

export type WalletCreateInput = z.input<typeof createSchema>;
export type WalletUpdateInput = z.input<typeof updateSchema>;

function toDto(w: Wallet, rates: Rates | null): WalletDto {
  return {
    id: w.id,
    name: w.name,
    currency: w.currency,
    amountMinor: w.amountMinor,
    amount: minorToInput(w.amountMinor, currencyDecimals(w.currency)),
    usdMinor: toUsdMinor(w.amountMinor, w.currency, rates),
    note: w.note,
    createdAt: w.createdAt.toISOString(),
    updatedAt: w.updatedAt.toISOString(),
  };
}

export async function listWallets(): Promise<WalletsResponse> {
  const [rows, { rates }] = await Promise.all([db.select().from(wallets).orderBy(asc(wallets.id)), getRates()]);
  const items = rows.map((w) => toDto(w, rates));
  const missing = new Set<string>();
  let total = 0;
  for (const w of items) {
    if (w.usdMinor === null) missing.add(w.currency);
    else total += w.usdMinor;
  }
  const last = rows.reduce<Date | null>((acc, w) => (!acc || w.updatedAt > acc ? w.updatedAt : acc), null);
  return {
    items,
    totalUsdMinor: total,
    missingCurrencies: [...missing],
    lastUpdatedAt: last?.toISOString() ?? null,
    staleDays: last ? Math.floor((Date.now() - last.getTime()) / 86_400_000) : null,
  };
}

async function findWallet(walletId: number): Promise<Wallet> {
  const [row] = await db.select().from(wallets).where(eq(wallets.id, walletId));
  if (!row) throw notFound(`Wallet ${walletId}`);
  return row;
}

export async function createWallet(input: unknown): Promise<WalletDto> {
  const v = parseInput(createSchema, input);
  const [row] = await db
    .insert(wallets)
    .values({
      name: v.name,
      currency: v.currency,
      amountMinor: toMinor(v.amount, v.currency, { allowNegative: true }),
      note: v.note,
    })
    .returning();
  return toDto(row, (await getRates()).rates);
}

export async function updateWallet(walletId: unknown, input: unknown): Promise<WalletDto> {
  const wid = parseInput(idSchema, walletId);
  const v = parseInput(updateSchema, input);
  const existing = await findWallet(wid);
  const nextCurrency = v.currency ?? existing.currency;
  const amountMinor =
    v.amount !== undefined
      ? toMinor(v.amount, nextCurrency, { allowNegative: true })
      : rescaleMinor(existing.amountMinor, existing.currency, nextCurrency);

  const [row] = await db
    .update(wallets)
    .set({
      name: v.name ?? existing.name,
      currency: nextCurrency,
      amountMinor,
      note: v.note === undefined ? existing.note : v.note,
      updatedAt: new Date(),
    })
    .where(eq(wallets.id, wid))
    .returning();
  return toDto(row, (await getRates()).rates);
}

export async function deleteWallet(walletId: unknown): Promise<void> {
  const wid = parseInput(idSchema, walletId);
  const deleted = await db.delete(wallets).where(eq(wallets.id, wid)).returning({ id: wallets.id });
  if (deleted.length === 0) throw notFound(`Wallet ${wid}`);
}
