import { expect, test } from "@playwright/test";
import { dateIn, monthIn, resetDb } from "./db";

test.beforeEach(resetDb);

test("wallets: create, update (incl. currency change), delete, totals in USD", async ({ request }) => {
  const created = await request.post("/api/wallets", { data: { name: "Euro card", currency: "EUR", amount: "400" } });
  expect(created.status()).toBe(201);
  const wallet = await created.json();
  expect(wallet).toMatchObject({ name: "Euro card", currency: "EUR", amountMinor: 40_000, amount: "400.00", usdMinor: 50_000 });

  await request.post("/api/wallets", { data: { name: "Cold", currency: "BTC", amount: 0.01 } });
  let list = await (await request.get("/api/wallets")).json();
  expect(list.totalUsdMinor).toBe(50_000 + 50_000); // 0.01 BTC = $500

  const patched = await request.patch(`/api/wallets/${wallet.id}`, { data: { amount: "800" } });
  expect(await patched.json()).toMatchObject({ amountMinor: 80_000, name: "Euro card" });

  // Changing only the currency keeps the number: 800 EUR -> 800 USD
  const usd = await (await request.patch(`/api/wallets/${wallet.id}`, { data: { currency: "USD" } })).json();
  expect(usd).toMatchObject({ currency: "USD", amount: "800.00" });

  expect((await request.delete(`/api/wallets/${wallet.id}`)).status()).toBe(204);
  expect((await request.delete(`/api/wallets/${wallet.id}`)).status()).toBe(404);
  list = await (await request.get("/api/wallets")).json();
  expect(list.items).toHaveLength(1);
});

test("validation errors are 400 with a readable message", async ({ request }) => {
  const bad = await request.post("/api/wallets", { data: { name: "X", currency: "RUB", amount: "1" } });
  expect(bad.status()).toBe(400);
  expect((await bad.json()).error).toMatchObject({ code: "validation_error", message: expect.stringContaining("Currency must be one of") });

  const badAmount = await request.post("/api/payments", {
    data: { amount: "0.001", dueDate: dateIn(1), category: "Bills", tag: "x" },
  });
  expect(badAmount.status()).toBe(400);
  expect((await badAmount.json()).error.message).toContain("max 2 decimals");

  const noCategory = await request.post("/api/payments", { data: { amount: "10", dueDate: dateIn(1), tag: "x" } });
  expect((await noCategory.json()).error.message).toContain("categoryId or category");
});

test("payments: bulk create is all-or-nothing, filters, paid toggle, copy forward", async ({ request }) => {
  const failed = await request.post("/api/payments", {
    data: [
      { amount: "100", dueDate: dateIn(1), category: "Rent", tag: "rent" },
      { amount: "-5", dueDate: dateIn(2), category: "Rent", tag: "rent" },
    ],
  });
  expect(failed.status()).toBe(400);
  expect((await failed.json()).error.message).toContain("Payment #2");
  expect((await (await request.get("/api/payments")).json()).items).toHaveLength(0);

  const ok = await request.post("/api/payments", {
    data: [
      { amount: "800", dueDate: dateIn(1, 1), category: "Rent", tag: "#rent" },
      { amount: "1700", currency: "GEL", dueDate: dateIn(2, 1), category: "Education", tag: "son", description: "School" },
    ],
  });
  expect(ok.status()).toBe(201);
  const [rent, school] = (await ok.json()).items;
  expect(rent).toMatchObject({ tag: "rent", category: "Rent", paid: false, usdMinor: 80_000 });
  expect(school).toMatchObject({ currency: "GEL", usdMinor: 68_000 }); // 1700 / 2.5

  const byMonth = await (await request.get(`/api/payments?month=${monthIn(2)}`)).json();
  expect(byMonth.items.map((p: { id: number }) => p.id)).toEqual([school.id]);

  await request.patch(`/api/payments/${rent.id}`, { data: { paid: true } });
  const unpaid = await (await request.get("/api/payments?status=unpaid")).json();
  expect(unpaid.items.map((p: { id: number }) => p.id)).toEqual([school.id]);

  const copies = await request.post(`/api/payments/${rent.id}/copy`, { data: { months: 3 } });
  expect(copies.status()).toBe(201);
  expect((await copies.json()).items.map((p: { dueDate: string; paid: boolean }) => [p.dueDate, p.paid])).toEqual([
    [dateIn(2, 1), false],
    [dateIn(3, 1), false],
    [dateIn(4, 1), false],
  ]);

  // A category in use cannot be deleted
  const cats = await (await request.get("/api/categories")).json();
  const rentCat = cats.find((c: { name: string }) => c.name === "Rent");
  expect(rentCat.paymentCount).toBe(4);
  expect((await request.delete(`/api/categories/${rentCat.id}`)).status()).toBe(409);
  expect(await (await request.get("/api/tags")).json()).toEqual(["rent", "son"]);
});

test("forecast endpoint matches the forecast rules", async ({ request }) => {
  await request.post("/api/wallets", { data: { name: "Cash", currency: "USD", amount: "1000" } });
  await request.post("/api/income-sources", { data: { name: "Salary", amount: "500", tag: "work" } });
  await request.post("/api/payments", { data: { amount: "1200", dueDate: dateIn(1), category: "Bills", tag: "x" } });

  const without = await (await request.get("/api/forecast")).json();
  expect(without.shortfall).toEqual({ month: monthIn(1), deficitMinor: 20_000 });

  const withIncome = await (await request.get("/api/forecast?income=1")).json();
  expect(withIncome.withIncome).toBe(true);
  expect(withIncome.shortfall).toBeNull();
  expect(withIncome.rows.find((r: { month: string }) => r.month === monthIn(1)).afterMinor).toBe(30_000);
});

test("API guard: foreign Host/Origin and non-JSON bodies are rejected", async ({ request }) => {
  expect((await request.get("/api/wallets", { headers: { host: "evil.example" } })).status()).toBe(403);
  const crossSite = await request.post("/api/wallets", {
    headers: { origin: "https://evil.example" },
    data: { name: "X", currency: "USD", amount: "1" },
  });
  expect(crossSite.status()).toBe(403);
  const textPlain = await request.post("/api/wallets", {
    headers: { "content-type": "text/plain" },
    data: JSON.stringify({ name: "X", currency: "USD", amount: "1" }),
  });
  expect(textPlain.status()).toBe(415);
  expect((await (await request.get("/api/wallets")).json()).items).toHaveLength(0);
});
