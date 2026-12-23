import "server-only";
import { and, asc, desc, eq, gte, lt, type SQL } from "drizzle-orm";
import * as z from "zod";
import { db } from "@/db";
import { categories, payments } from "@/db/schema";
import type { PaymentDto, PaymentsResponse } from "@/lib/api-types";
import { currencyDecimals } from "@/lib/currencies";
import { addMonths, addMonthsToDate, monthOf, toIsoDate } from "@/lib/dates";
import { minorToInput, toUsdMinor, type Rates } from "@/lib/money";
import { assertCategoryExists, ensureCategory, type Executor } from "./categories";
import { AppError, notFound, parseInput } from "./errors";
import { getRates } from "./rates";
import {
  amountInput,
  categoryName,
  currency,
  id as idSchema,
  isoDate,
  monthKey,
  optionalText,
  rescaleMinor,
  tag,
  toMinor,
} from "./schemas";

/** A category is given either by id or by name (created if it does not exist). */
const categoryRef = {
  categoryId: z.coerce.number().int().positive().optional(),
  category: categoryName.optional(),
};

const createSchema = z
  .object({
    amount: amountInput,
    currency: currency.default("USD"),
    dueDate: isoDate,
    ...categoryRef,
    tag,
    description: optionalText,
    paid: z.boolean().default(false),
  })
  .refine((v) => (v.categoryId === undefined) !== (v.category === undefined), {
    error: "Give either categoryId or category (name)",
    path: ["category"],
  });

const updateSchema = z
  .object({
    amount: amountInput.optional(),
    currency: currency.optional(),
    dueDate: isoDate.optional(),
    ...categoryRef,
    tag: tag.optional(),
    description: optionalText.optional(),
    paid: z.boolean().optional(),
  })
  .refine((v) => v.categoryId === undefined || v.category === undefined, {
    error: "Give either categoryId or category (name), not both",
    path: ["category"],
  });

const filtersSchema = z.object({
  month: monthKey.optional(),
  categoryId: z.coerce.number().int().positive().optional(),
  tag: z
    .string()
    .trim()
    .transform((s) => s.replace(/^#+/, ""))
    .optional(),
  status: z.enum(["paid", "unpaid"]).optional(),
});

export type PaymentCreateInput = z.input<typeof createSchema>;
export type PaymentUpdateInput = z.input<typeof updateSchema>;
export type PaymentFilters = z.input<typeof filtersSchema>;

const selectFields = {
  id: payments.id,
  amountMinor: payments.amountMinor,
  currency: payments.currency,
  dueDate: payments.dueDate,
  categoryId: payments.categoryId,
  category: categories.name,
  tag: payments.tag,
  description: payments.description,
  paid: payments.paid,
};
type PaymentRow = Awaited<ReturnType<typeof selectPayments>>[number];

function toDto(p: PaymentRow, rates: Rates | null, currentMonthStart: string): PaymentDto {
  return {
    ...p,
    amount: minorToInput(p.amountMinor, currencyDecimals(p.currency)),
    usdMinor: toUsdMinor(p.amountMinor, p.currency, rates),
    overdue: !p.paid && p.dueDate < currentMonthStart,
  };
}

const currentMonthStart = () => `${monthOf(toIsoDate(new Date()))}-01`;

/** Raw rows for internal use (forecast). */
export async function selectPayments(filters: PaymentFilters = {}) {
  const f = parseInput(filtersSchema, filters);
  const where: SQL[] = [];
  if (f.month) {
    where.push(gte(payments.dueDate, `${f.month}-01`));
    where.push(lt(payments.dueDate, `${addMonths(f.month, 1)}-01`));
  }
  if (f.categoryId) where.push(eq(payments.categoryId, f.categoryId));
  if (f.tag) where.push(eq(payments.tag, f.tag));
  if (f.status) where.push(eq(payments.paid, f.status === "paid"));

  return db
    .select(selectFields)
    .from(payments)
    .innerJoin(categories, eq(categories.id, payments.categoryId))
    .where(where.length ? and(...where) : undefined)
    .orderBy(asc(payments.dueDate), desc(payments.id));
}

export async function listPayments(filters: PaymentFilters = {}): Promise<PaymentsResponse> {
  const [rows, { rates }] = await Promise.all([selectPayments(filters), getRates()]);
  const start = currentMonthStart();
  return { items: rows.map((p) => toDto(p, rates, start)) };
}

async function getPayment(paymentId: number, tx: Executor = db): Promise<PaymentDto> {
  const [row] = await tx
    .select(selectFields)
    .from(payments)
    .innerJoin(categories, eq(categories.id, payments.categoryId))
    .where(eq(payments.id, paymentId));
  if (!row) throw notFound(`Payment ${paymentId}`);
  return toDto(row, (await getRates()).rates, currentMonthStart());
}

async function resolveCategory(v: { categoryId?: number; category?: string }, tx: Executor): Promise<number | undefined> {
  if (v.category !== undefined) return ensureCategory(v.category, tx);
  if (v.categoryId !== undefined) {
    await assertCategoryExists(v.categoryId, tx);
    return v.categoryId;
  }
  return undefined;
}

async function insertOne(input: unknown, tx: Executor): Promise<number> {
  const v = parseInput(createSchema, input);
  const categoryId = (await resolveCategory(v, tx))!;
  const [row] = await tx
    .insert(payments)
    .values({
      amountMinor: toMinor(v.amount, v.currency, { allowNegative: false }),
      currency: v.currency,
      dueDate: v.dueDate,
      categoryId,
      tag: v.tag,
      description: v.description,
      paid: v.paid,
    })
    .returning({ id: payments.id });
  return row.id;
}

export async function createPayment(input: unknown): Promise<PaymentDto> {
  const newId = await insertOne(input, db);
  return getPayment(newId);
}

/** Creates several payments in one transaction: all or nothing. */
export async function createPayments(inputs: unknown): Promise<PaymentsResponse> {
  const list = parseInput(z.array(z.unknown()).min(1, "Give at least one payment").max(500, "At most 500 payments"), inputs);
  const ids = await db.transaction(async (tx) => {
    const created: number[] = [];
    for (const [i, input] of list.entries()) {
      try {
        created.push(await insertOne(input, tx));
      } catch (err) {
        if (err instanceof AppError) {
          throw new AppError(err.status, err.code, `Payment #${i + 1}: ${err.message}`, err.issues);
        }
        throw err;
      }
    }
    return created;
  });
  const all = await listPayments();
  const idSet = new Set(ids);
  return { items: all.items.filter((p) => idSet.has(p.id)) };
}

export async function updatePayment(paymentId: unknown, input: unknown): Promise<PaymentDto> {
  const pid = parseInput(idSchema, paymentId);
  const v = parseInput(updateSchema, input);
  const [existing] = await db.select().from(payments).where(eq(payments.id, pid));
  if (!existing) throw notFound(`Payment ${pid}`);
  const nextCurrency = v.currency ?? existing.currency;

  await db.transaction(async (tx) => {
    const categoryId = await resolveCategory(v, tx);
    await tx
      .update(payments)
      .set({
        amountMinor:
          v.amount !== undefined
            ? toMinor(v.amount, nextCurrency, { allowNegative: false })
            : rescaleMinor(existing.amountMinor, existing.currency, nextCurrency),
        currency: nextCurrency,
        dueDate: v.dueDate ?? existing.dueDate,
        categoryId: categoryId ?? existing.categoryId,
        tag: v.tag ?? existing.tag,
        description: v.description === undefined ? existing.description : v.description,
        paid: v.paid ?? existing.paid,
      })
      .where(eq(payments.id, pid));
  });
  return getPayment(pid);
}

export async function deletePayment(paymentId: unknown): Promise<void> {
  const pid = parseInput(idSchema, paymentId);
  const deleted = await db.delete(payments).where(eq(payments.id, pid)).returning({ id: payments.id });
  if (deleted.length === 0) throw notFound(`Payment ${pid}`);
}

const copySchema = z.object({
  months: z.coerce.number().int().min(1, "At least 1 month").max(36, "At most 36 months"),
});

/** Duplicates a payment into the next N months (same day, clamped to month end), as unpaid. */
export async function copyPaymentForward(paymentId: unknown, input: unknown): Promise<PaymentsResponse> {
  const pid = parseInput(idSchema, paymentId);
  const { months } = parseInput(copySchema, input);
  const [source] = await db.select().from(payments).where(eq(payments.id, pid));
  if (!source) throw notFound(`Payment ${pid}`);

  const created = await db
    .insert(payments)
    .values(
      Array.from({ length: months }, (_, i) => ({
        amountMinor: source.amountMinor,
        currency: source.currency,
        dueDate: addMonthsToDate(source.dueDate, i + 1),
        categoryId: source.categoryId,
        tag: source.tag,
        description: source.description,
      })),
    )
    .returning({ id: payments.id });
  const idSet = new Set(created.map((r) => r.id));
  const all = await listPayments();
  return { items: all.items.filter((p) => idSet.has(p.id)) };
}
