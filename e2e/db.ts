import { config } from "dotenv";
import { Pool } from "pg";

const env = config({ path: ".env.test", quiet: true, processEnv: {} }).parsed ?? {};
// One pool per worker, shared by all spec files; it lets the process exit when idle.
export const pool = new Pool({ connectionString: env.DATABASE_URL, allowExitOnIdle: true });

const pad = (n: number) => String(n).padStart(2, "0");

/** Local date `monthOffset` months from now, on `day` (clamped). */
export function dateIn(monthOffset: number, day = 10) {
  const now = new Date();
  const d = new Date(now.getFullYear(), now.getMonth() + monthOffset, 1);
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(Math.min(day, last))}`;
}
export const monthIn = (offset: number) => dateIn(offset).slice(0, 7);

export async function resetDb() {
  await pool.query("TRUNCATE payments, categories, wallets, income_sources, exchange_rates RESTART IDENTITY CASCADE");
  // Fixed rates (1 USD = x). 1 BTC = $50,000. Fresh timestamp so the app never calls the APIs.
  await pool.query("INSERT INTO exchange_rates (base, rates, fetched_at) VALUES ('USD', $1, now())", [
    JSON.stringify({ USD: 1, EUR: 0.8, GEL: 2.5, BYN: 3, KZT: 500, BTC: 0.00002 }),
  ]);
}

export async function addWallet(name: string, currency: string, amount: number) {
  await pool.query("INSERT INTO wallets (name, currency, amount_minor) VALUES ($1, $2, $3)", [
    name,
    currency,
    Math.round(amount * 100),
  ]);
}

export async function addIncome(name: string, amount: number, currency = "USD", enabled = true) {
  await pool.query(
    "INSERT INTO income_sources (name, amount_minor, currency, tag, enabled) VALUES ($1, $2, $3, 'test', $4)",
    [name, Math.round(amount * 100), currency, enabled],
  );
}

export async function addPayment(dueDate: string, amount: number, opts: { paid?: boolean; currency?: string; category?: string } = {}) {
  const category = opts.category ?? "Bills";
  const { rows } = await pool.query(
    "INSERT INTO categories (name) VALUES ($1) ON CONFLICT (name) DO UPDATE SET name = excluded.name RETURNING id",
    [category],
  );
  await pool.query(
    "INSERT INTO payments (amount_minor, currency, due_date, category_id, tag, paid) VALUES ($1, $2, $3, $4, 'test', $5)",
    [Math.round(amount * 100), opts.currency ?? "USD", dueDate, rows[0].id, opts.paid ?? false],
  );
}
