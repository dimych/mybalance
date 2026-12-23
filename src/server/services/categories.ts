import "server-only";
import { asc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { categories, incomeSources, payments } from "@/db/schema";
import type { CategoryDto } from "@/lib/api-types";
import { conflict, notFound, parseInput } from "./errors";
import { id as idSchema } from "./schemas";

/** Either the main client or a transaction. */
export type Executor = typeof db | Parameters<Parameters<typeof db.transaction>[0]>[0];

export async function listCategories(): Promise<CategoryDto[]> {
  return db
    .select({
      id: categories.id,
      name: categories.name,
      paymentCount: sql<number>`count(${payments.id})::int`,
    })
    .from(categories)
    .leftJoin(payments, eq(payments.categoryId, categories.id))
    .groupBy(categories.id)
    .orderBy(asc(categories.name));
}

/** Returns the id of the category with this name, creating it if needed. */
export async function ensureCategory(name: string, tx: Executor = db): Promise<number> {
  const [row] = await tx
    .insert(categories)
    .values({ name })
    .onConflictDoUpdate({ target: categories.name, set: { name } })
    .returning({ id: categories.id });
  return row.id;
}

export async function assertCategoryExists(categoryId: number, tx: Executor = db): Promise<void> {
  const [row] = await tx.select({ id: categories.id }).from(categories).where(eq(categories.id, categoryId));
  if (!row) throw notFound(`Category ${categoryId}`);
}

export async function deleteCategory(categoryId: unknown): Promise<void> {
  const cid = parseInput(idSchema, categoryId);
  const [{ count }] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(payments)
    .where(eq(payments.categoryId, cid));
  if (count > 0) throw conflict(`Category ${cid} has ${count} payment(s) and cannot be deleted`);
  const deleted = await db.delete(categories).where(eq(categories.id, cid)).returning({ id: categories.id });
  if (deleted.length === 0) throw notFound(`Category ${cid}`);
}

/** All tags used by payments and income sources, for autocomplete. */
export async function listTags(): Promise<string[]> {
  const rows = await db
    .selectDistinct({ tag: payments.tag })
    .from(payments)
    .union(db.selectDistinct({ tag: incomeSources.tag }).from(incomeSources));
  return rows
    .map((r) => r.tag)
    .filter(Boolean)
    .sort();
}
