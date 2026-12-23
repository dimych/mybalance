import "server-only";
import { asc, eq } from "drizzle-orm";
import * as z from "zod";
import { db } from "@/db";
import { incomeSources, type IncomeSource } from "@/db/schema";
import type { IncomeSourceDto, IncomeSourcesResponse } from "@/lib/api-types";
import { currencyDecimals } from "@/lib/currencies";
import { minorToInput, toUsdMinor, type Rates } from "@/lib/money";
import { notFound, parseInput } from "./errors";
import { getRates } from "./rates";
import { amountInput, currency, id as idSchema, name, optionalText, rescaleMinor, tag, toMinor } from "./schemas";

const createSchema = z.object({
  name,
  currency: currency.default("USD"),
  amount: amountInput,
  tag,
  description: optionalText,
  enabled: z.boolean().default(true),
});
const updateSchema = z.object({
  name: name.optional(),
  currency: currency.optional(),
  amount: amountInput.optional(),
  tag: tag.optional(),
  description: optionalText.optional(),
  enabled: z.boolean().optional(),
});

export type IncomeSourceCreateInput = z.input<typeof createSchema>;
export type IncomeSourceUpdateInput = z.input<typeof updateSchema>;

function toDto(s: IncomeSource, rates: Rates | null): IncomeSourceDto {
  return {
    id: s.id,
    name: s.name,
    currency: s.currency,
    amountMinor: s.amountMinor,
    amount: minorToInput(s.amountMinor, currencyDecimals(s.currency)),
    usdMinor: toUsdMinor(s.amountMinor, s.currency, rates),
    tag: s.tag,
    description: s.description,
    enabled: s.enabled,
  };
}

export async function listIncomeSources(): Promise<IncomeSourcesResponse> {
  const [rows, { rates }] = await Promise.all([
    db.select().from(incomeSources).orderBy(asc(incomeSources.id)),
    getRates(),
  ]);
  const items = rows.map((s) => toDto(s, rates));
  const missing = new Set<string>();
  let total = 0;
  for (const s of items) {
    if (!s.enabled) continue;
    if (s.usdMinor === null) missing.add(s.currency);
    else total += s.usdMinor;
  }
  return { items, totalEnabledUsdMinor: total, missingCurrencies: [...missing] };
}

export async function createIncomeSource(input: unknown): Promise<IncomeSourceDto> {
  const v = parseInput(createSchema, input);
  const [row] = await db
    .insert(incomeSources)
    .values({
      name: v.name,
      currency: v.currency,
      amountMinor: toMinor(v.amount, v.currency, { allowNegative: false }),
      tag: v.tag,
      description: v.description,
      enabled: v.enabled,
    })
    .returning();
  return toDto(row, (await getRates()).rates);
}

export async function updateIncomeSource(sourceId: unknown, input: unknown): Promise<IncomeSourceDto> {
  const sid = parseInput(idSchema, sourceId);
  const v = parseInput(updateSchema, input);
  const [existing] = await db.select().from(incomeSources).where(eq(incomeSources.id, sid));
  if (!existing) throw notFound(`Income source ${sid}`);
  const nextCurrency = v.currency ?? existing.currency;

  const [row] = await db
    .update(incomeSources)
    .set({
      name: v.name ?? existing.name,
      currency: nextCurrency,
      amountMinor:
        v.amount !== undefined
          ? toMinor(v.amount, nextCurrency, { allowNegative: false })
          : rescaleMinor(existing.amountMinor, existing.currency, nextCurrency),
      tag: v.tag ?? existing.tag,
      description: v.description === undefined ? existing.description : v.description,
      enabled: v.enabled ?? existing.enabled,
    })
    .where(eq(incomeSources.id, sid))
    .returning();
  return toDto(row, (await getRates()).rates);
}

export async function deleteIncomeSource(sourceId: unknown): Promise<void> {
  const sid = parseInput(idSchema, sourceId);
  const deleted = await db.delete(incomeSources).where(eq(incomeSources.id, sid)).returning({ id: incomeSources.id });
  if (deleted.length === 0) throw notFound(`Income source ${sid}`);
}
