import { expect, test } from "@playwright/test";
import { resetDb } from "./db";

test.beforeEach(resetDb);

test("adds and edits wallets, totals are normalized to USD", async ({ page }) => {
  await page.goto("/wallets");
  const add = page.getByRole("form", { name: "Add wallet" });

  await add.getByLabel("Name").fill("Cash");
  await add.getByLabel("Amount").fill("1,000");
  await add.getByRole("button", { name: "Add wallet" }).click();
  await expect(page.getByTestId("wallets-total")).toHaveText("$1,000.00");

  await add.getByLabel("Name").fill("Euro card");
  await expect(add.getByLabel("Currency").locator("option")).toHaveText([
    "USD — US dollar",
    "EUR — Euro",
    "GEL — Georgian lari",
    "BYN — Belarusian ruble",
    "KZT — Kazakhstani tenge",
    "BTC — Bitcoin",
  ]);
  await add.getByLabel("Currency").selectOption("EUR");
  await add.getByLabel("Amount").fill("400");
  await add.getByRole("button", { name: "Add wallet" }).click();
  await expect(page.getByTestId("wallets-total")).toHaveText("$1,500.00");
  await expect(page.getByTestId("wallet-row").filter({ hasText: "Euro card" })).toContainText("≈ $500.00");

  // Edit the cash wallet
  await page.getByTestId("wallet-row").filter({ hasText: "Cash" }).getByRole("button", { name: "Edit" }).click();
  const edit = page.getByRole("form", { name: "Edit wallet" });
  await edit.getByLabel("Amount").fill("250.50");
  await edit.getByRole("button", { name: "Save" }).click();
  await expect(page.getByTestId("wallets-total")).toHaveText("$750.50");

  // Validation error keeps the input
  await add.getByLabel("Name").fill("Broken");
  await add.getByLabel("Amount").fill("abc");
  await add.getByRole("button", { name: "Add wallet" }).click();
  await expect(add.getByRole("alert")).toContainText("Enter an amount");
  await expect(add.getByLabel("Name")).toHaveValue("Broken");
});

test("monthly income sources can be added and switched off", async ({ page }) => {
  await page.goto("/wallets");
  const add = page.getByRole("form", { name: "Add income" });
  await add.getByLabel("Name").fill("Salary");
  await add.getByLabel("Per month").fill("2000");
  await add.getByLabel("Tag").fill("#work");
  await add.getByRole("button", { name: "Add income" }).click();
  await expect(page.getByTestId("income-total")).toHaveText("$2,000.00");

  await add.getByLabel("Name").fill("YouTube");
  await add.getByLabel("Per month").fill("400");
  await add.getByLabel("Currency").selectOption("EUR");
  await add.getByLabel("Tag").fill("content");
  await add.getByRole("button", { name: "Add income" }).click();
  await expect(page.getByTestId("income-total")).toHaveText("$2,500.00");

  await page.getByRole("checkbox", { name: "Count YouTube" }).click();
  await expect(page.getByTestId("income-total")).toHaveText("$2,000.00");
  await expect(page.getByTestId("income-row").filter({ hasText: "Salary" })).toContainText("#work");
});

test("BTC wallet keeps 8 decimals and is converted to USD", async ({ page }) => {
  await page.goto("/wallets");
  const add = page.getByRole("form", { name: "Add wallet" });
  await add.getByLabel("Name").fill("Cold wallet");
  await add.getByLabel("Currency").selectOption("BTC");
  await add.getByLabel("Amount").fill("0.01234567");
  await add.getByRole("button", { name: "Add wallet" }).click();

  const row = page.getByTestId("wallet-row").filter({ hasText: "Cold wallet" });
  await expect(row).toContainText("₿0.01234567");
  await expect(row).toContainText("≈ $617.28");
  await expect(page.getByTestId("wallets-total")).toHaveText("$617.28");

  await row.getByRole("button", { name: "Edit" }).click();
  await expect(page.getByRole("form", { name: "Edit wallet" }).getByLabel("Amount")).toHaveValue("0.01234567");
});
