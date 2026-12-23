import { expect, test } from "@playwright/test";
import { addPayment, dateIn, monthIn, resetDb } from "./db";

test.beforeEach(resetDb);

test("creates a payment with a new category, marks it paid, copies it forward", async ({ page }) => {
  await page.goto("/payments");
  const add = page.getByRole("form", { name: "Add payment" });

  await add.getByLabel("Amount").fill("1200");
  await add.getByLabel("Date").fill(dateIn(0, 5));
  await add.getByRole("textbox", { name: "New category" }).fill("Rent");
  await add.getByLabel("Tag").fill("#home");
  await add.getByLabel("Description (optional)").fill("Flat");
  await add.getByRole("button", { name: "Add" }).click();

  const row = page.getByTestId("payment-row").filter({ hasText: "Rent" });
  await expect(row).toHaveCount(1);
  await expect(row).toContainText("#home");
  await expect(row).toContainText("$1,200.00");

  await row.getByRole("checkbox", { name: "Paid" }).click();
  await expect(row.getByRole("checkbox", { name: "Paid" })).toHaveAttribute("aria-checked", "true");

  await row.getByRole("button", { name: "Copy forward" }).click();
  const copy = page.getByRole("form", { name: "Copy forward" });
  await copy.getByLabel("Months").fill("2");
  await copy.getByRole("button", { name: "Copy" }).click();

  await expect(page.getByTestId("payment-row").filter({ hasText: "Rent" })).toHaveCount(3);
  // Copies are unpaid
  await expect(page.getByRole("checkbox", { name: "Paid", checked: false })).toHaveCount(2);
  await expect(page.getByText(dateIn(2, 5))).toBeVisible();
});

test("validates required fields and keeps typed values", async ({ page }) => {
  await page.goto("/payments");
  const add = page.getByRole("form", { name: "Add payment" });
  await add.getByLabel("Amount").fill("50");
  await add.getByRole("textbox", { name: "New category" }).fill("Food");
  await add.getByRole("button", { name: "Add" }).click();
  await expect(add.getByRole("alert")).toContainText("Tag is required");
  await expect(add.getByLabel("Amount")).toHaveValue("50");
});

test("filters by month from the forecast and marks overdue payments", async ({ page }) => {
  await addPayment(dateIn(-1), 120, { category: "Phone" });
  await addPayment(dateIn(1), 900, { category: "Insurance" });

  await page.goto("/");
  await page.getByTestId(`row-${monthIn(1)}`).getByRole("link").click();
  await expect(page).toHaveURL(new RegExp(`month=${monthIn(1)}`));
  await expect(page.getByTestId("payment-row")).toHaveCount(1);
  await expect(page.getByTestId("payment-row")).toContainText("Insurance");

  await page.goto("/payments");
  await expect(page.getByTestId("payment-row").filter({ hasText: "Phone" })).toContainText("overdue");

  // Used category cannot be deleted; an unused one can.
  await expect(page.getByRole("button", { name: "Delete category Phone" })).toHaveCount(0);
});
