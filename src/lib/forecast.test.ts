import { describe, expect, it } from "vitest";
import { buildForecast, type ForecastInput } from "./forecast";

const base: ForecastInput = {
  today: "2026-12-22",
  year: 2026,
  payments: [],
  balanceUsdMinor: 300_000,
  monthlyIncomeUsdMinor: 0,
  withIncome: false,
};
const p = (dueDate: string, usd: number, paid = false) => ({ dueDate, amountUsdMinor: usd * 100, paid });
const row = (f: ReturnType<typeof buildForecast>, month: string) => f.rows.find((r) => r.month === month)!;

describe("buildForecast", () => {
  it("shows Jan–Dec of the current year when there are no future payments", () => {
    const f = buildForecast(base);
    expect(f.rows.map((r) => r.month)).toEqual([
      "2026-01", "2026-02", "2026-03", "2026-04", "2026-05", "2026-06",
      "2026-07", "2026-08", "2026-09", "2026-10", "2026-11", "2026-12",
    ]);
    expect(f.rows.slice(0, 11).every((r) => r.kind === "past")).toBe(true);
    expect(row(f, "2026-12").kind).toBe("current");
    expect(f.shortfall).toBeNull();
  });

  it("extends the current year up to the last month with a payment", () => {
    const f = buildForecast({ ...base, payments: [p("2027-03-10", 100, true)] });
    expect(f.rows.at(-1)!.month).toBe("2027-03");
    expect(row(f, "2027-01").kind).toBe("future");
  });

  it("past months have no balance and show the paid/unpaid split", () => {
    const f = buildForecast({ ...base, payments: [p("2026-10-01", 900, true), p("2026-10-15", 120)] });
    const oct = row(f, "2026-10");
    expect(oct).toMatchObject({
      kind: "past",
      plannedMinor: 102_000,
      paidMinor: 90_000,
      unpaidMinor: 12_000,
      unpaidCount: 1,
      toPayMinor: null,
      beforeMinor: null,
      afterMinor: null,
    });
  });

  it("rolls the balance forward month to month and flags the first negative month", () => {
    const f = buildForecast({
      ...base,
      payments: [p("2026-12-25", 1200), p("2027-01-05", 1500), p("2027-02-01", 700)],
    });
    expect(row(f, "2026-12")).toMatchObject({ toPayMinor: 120_000, beforeMinor: 300_000, afterMinor: 180_000 });
    expect(row(f, "2027-01")).toMatchObject({ beforeMinor: 180_000, afterMinor: 30_000 });
    expect(row(f, "2027-02")).toMatchObject({ beforeMinor: 30_000, afterMinor: -40_000 });
    expect(f.shortfall).toEqual({ month: "2027-02", deficitMinor: 40_000 });
  });

  it("does not count paid payments in the current or future months", () => {
    const f = buildForecast({ ...base, payments: [p("2026-12-05", 500, true), p("2026-12-25", 200), p("2027-01-10", 50, true)] });
    expect(row(f, "2026-12")).toMatchObject({ plannedMinor: 70_000, toPayMinor: 20_000, afterMinor: 280_000 });
    expect(row(f, "2027-01")).toMatchObject({ toPayMinor: 0, afterMinor: 280_000 });
  });

  it("moves unpaid payments from earlier months into the current month as overdue", () => {
    const f = buildForecast({
      ...base,
      payments: [p("2026-11-15", 120), p("2025-06-01", 30), p("2026-12-25", 1200)],
    });
    expect(row(f, "2026-12")).toMatchObject({
      overdueMinor: 15_000,
      overdueCount: 2,
      toPayMinor: 135_000,
      afterMinor: 165_000,
    });
    // Past month still shows it as unpaid.
    expect(row(f, "2026-11").unpaidCount).toBe(1);
  });

  it("adds monthly income only to future months and only in income mode", () => {
    const payments = [p("2026-12-20", 1000), p("2027-01-10", 3000)];
    const without = buildForecast({ ...base, payments, monthlyIncomeUsdMinor: 200_000 });
    expect(row(without, "2027-01")).toMatchObject({ incomeMinor: null, afterMinor: -100_000 });
    expect(without.shortfall?.month).toBe("2027-01");

    const withInc = buildForecast({ ...base, payments, monthlyIncomeUsdMinor: 200_000, withIncome: true });
    expect(row(withInc, "2026-12")).toMatchObject({ incomeMinor: null, afterMinor: 200_000 });
    expect(row(withInc, "2027-01")).toMatchObject({ incomeMinor: 200_000, afterMinor: 100_000 });
    expect(withInc.shortfall).toBeNull();
  });

  it("past year: 12 rows, all past, no balance, no extension", () => {
    const f = buildForecast({
      ...base,
      today: "2027-01-10",
      year: 2026,
      payments: [p("2026-05-01", 100), p("2027-06-01", 100)],
      withIncome: true,
      monthlyIncomeUsdMinor: 100_000,
    });
    expect(f.rows).toHaveLength(12);
    expect(f.rows.every((r) => r.kind === "past" && r.afterMinor === null && r.incomeMinor === null)).toBe(true);
    expect(f.shortfall).toBeNull();
  });

  it("flags the current month when the balance is already not enough", () => {
    const f = buildForecast({ ...base, balanceUsdMinor: 10_000, payments: [p("2026-12-30", 150)] });
    expect(f.shortfall).toEqual({ month: "2026-12", deficitMinor: 5_000 });
  });

  it("rejects future years", () => {
    expect(() => buildForecast({ ...base, year: 2027 })).toThrow();
  });
});
