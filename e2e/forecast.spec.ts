import { expect, test } from "@playwright/test";
import { addIncome, addPayment, addWallet, dateIn, monthIn, resetDb } from "./db";

test.beforeEach(resetDb);

test("rolls the balance forward, counts overdue, and flags the first short month", async ({ page }) => {
  await addWallet("Cash", "USD", 600);
  await addWallet("Euro card", "EUR", 320); // = $400
  await addPayment(dateIn(-1), 120); // overdue
  await addPayment(dateIn(0, 1), 500, { paid: true }); // paid -> ignored
  await addPayment(dateIn(0, 28), 300);
  await addPayment(dateIn(1), 900);
  await addIncome("Salary", 500);

  await page.goto("/");
  await expect(page.getByTestId("balance")).toHaveText("$1,000.00");

  const current = page.getByTestId(`row-${monthIn(0)}`);
  await expect(current).toHaveAttribute("data-kind", "current");
  await expect(current.getByTestId("to-pay")).toContainText("$420.00");
  await expect(current.getByTestId("overdue")).toContainText("$120.00 overdue (1)");
  await expect(current.getByTestId("after")).toHaveText("$580.00");

  const next = page.getByTestId(`row-${monthIn(1)}`);
  await expect(next.getByTestId("after")).toHaveText("-$320.00");
  await expect(next).toHaveAttribute("data-negative", "true");
  await expect(page.getByTestId("shortfall")).toContainText("short by $320.00");

  // With income: next month gets +$500 -> $180 left, no shortfall.
  await page.getByRole("link", { name: "With income" }).click();
  await expect(page).toHaveURL(/income=1/);
  await expect(page.getByTestId(`row-${monthIn(1)}`).getByTestId("after")).toHaveText("$180.00");
  await expect(page.getByTestId(`row-${monthIn(0)}`).getByTestId("after")).toHaveText("$580.00");
  await expect(page.getByTestId("covered")).toBeVisible();
});

test("extends the table to the last month that has a payment", async ({ page }) => {
  await addPayment(dateIn(20), 10);
  await page.goto("/");
  await expect(page.getByTestId(`row-${monthIn(20)}`)).toBeVisible();
  await expect(page.getByTestId(`row-${monthIn(21)}`)).toHaveCount(0);
});

test("switches to the previous year: past rows only, no balance", async ({ page }) => {
  const year = new Date().getFullYear();
  await addWallet("Cash", "USD", 100);
  await addPayment(`${year - 1}-05-10`, 75, { paid: true });
  await addPayment(`${year - 1}-05-20`, 25);

  await page.goto("/");
  await page.getByRole("link", { name: "Previous year" }).click();
  await expect(page.getByTestId("year")).toHaveText(String(year - 1));
  await expect(page.locator("[data-kind]")).toHaveCount(12);
  await expect(page.locator('[data-kind="past"]')).toHaveCount(12);
  await expect(page.getByRole("columnheader", { name: "Balance after" })).toHaveCount(0);
  const may = page.getByTestId(`row-${year - 1}-05`);
  await expect(may.getByTestId("to-pay")).toContainText("$100.00");
  await expect(may).toContainText("1 · $25.00");

  await page.getByRole("link", { name: "Next year" }).click();
  await expect(page.getByTestId("year")).toHaveText(String(year));
});
