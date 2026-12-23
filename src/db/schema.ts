import {
  bigint,
  boolean,
  date,
  index,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
  varchar,
} from "drizzle-orm/pg-core";

/** Money is stored in minor units (cents) of the row's currency. */
const money = (name: string) => bigint(name, { mode: "number" });

export const wallets = pgTable("wallets", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  currency: varchar("currency", { length: 3 }).notNull(),
  amountMinor: money("amount_minor").notNull(),
  note: text("note"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const categories = pgTable("categories", {
  id: serial("id").primaryKey(),
  name: text("name").notNull().unique(),
});

export const payments = pgTable(
  "payments",
  {
    id: serial("id").primaryKey(),
    amountMinor: money("amount_minor").notNull(),
    currency: varchar("currency", { length: 3 }).notNull().default("USD"),
    dueDate: date("due_date", { mode: "string" }).notNull(),
    categoryId: integer("category_id")
      .notNull()
      .references(() => categories.id, { onDelete: "restrict" }),
    tag: text("tag").notNull(),
    description: text("description"),
    paid: boolean("paid").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("payments_due_date_idx").on(t.dueDate)],
);

export const incomeSources = pgTable("income_sources", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  amountMinor: money("amount_minor").notNull(),
  currency: varchar("currency", { length: 3 }).notNull().default("USD"),
  tag: text("tag").notNull(),
  description: text("description"),
  enabled: boolean("enabled").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/** One row per base currency (we only use USD): 1 base = rates[code] units of code. */
export const exchangeRates = pgTable("exchange_rates", {
  base: varchar("base", { length: 3 }).primaryKey(),
  rates: jsonb("rates").$type<Record<string, number>>().notNull(),
  fetchedAt: timestamp("fetched_at", { withTimezone: true }).notNull(),
});

export type Wallet = typeof wallets.$inferSelect;
export type Category = typeof categories.$inferSelect;
export type Payment = typeof payments.$inferSelect;
export type IncomeSource = typeof incomeSources.$inferSelect;
