import { describe, expect, it } from "vitest";
import { formatMoney, minorToInput, parseAmountToMinor, toUsdMinor } from "./money";
import { addMonths, addMonthsToDate, isValidIsoDate } from "./dates";

describe("parseAmountToMinor", () => {
  it.each([
    ["100", 10_000],
    ["1,234.56", 123_456],
    ["1 234,5", 123_450],
    ["-50", -5_000],
    ["0.07", 7],
    ["1,000", 100_000],
  ])("%s -> %d", (input, expected) => expect(parseAmountToMinor(input)).toBe(expected));

  it.each(["", "abc", "1.234", "1..2", "--1"])("rejects %j", (input) => expect(parseAmountToMinor(input)).toBeNull());
});

describe("money helpers", () => {
  it("formats and round-trips", () => {
    expect(formatMoney(123_456)).toBe("$1,234.56");
    expect(minorToInput(-5)).toBe("-0.05");
    expect(minorToInput(123_450)).toBe("1234.50");
  });

  it("converts to USD by '1 USD = rate X'", () => {
    expect(toUsdMinor(10_000, "USD", null)).toBe(10_000);
    expect(toUsdMinor(10_000, "EUR", { EUR: 0.8 })).toBe(12_500);
    expect(toUsdMinor(10_000, "KZT", { EUR: 0.8 })).toBeNull();
  });

  it("handles BTC with 8 decimals", () => {
    expect(parseAmountToMinor("0.5", 8)).toBe(50_000_000);
    expect(parseAmountToMinor("0,00012345", 8)).toBe(12_345);
    expect(parseAmountToMinor("0,123", 8)).toBe(12_300_000);
    expect(parseAmountToMinor("0.123456789", 8)).toBeNull();
    expect(minorToInput(50_000_000, 8)).toBe("0.50");
    expect(minorToInput(12_345, 8)).toBe("0.00012345");
    expect(formatMoney(12_345_678, "BTC")).toBe("₿0.12345678");
    // 1 USD = 0.00002 BTC -> 1 BTC = $50,000; 0.5 BTC = $25,000
    expect(toUsdMinor(50_000_000, "BTC", { BTC: 0.00002 })).toBe(2_500_000);
  });

  it("formats the other supported currencies", () => {
    expect(formatMoney(123_456, "EUR")).toBe("€1,234.56");
    expect(formatMoney(100_000, "KZT")).toMatch(/KZT\s?1,000\.00/);
    expect(formatMoney(100_000, "GEL")).toMatch(/GEL\s?1,000\.00/);
    expect(formatMoney(100_000, "BYN")).toMatch(/BYN\s?1,000\.00/);
  });
});

describe("date helpers", () => {
  it("adds months across year boundaries and clamps day", () => {
    expect(addMonths("2026-12", 1)).toBe("2027-01");
    expect(addMonths("2026-01", -1)).toBe("2025-12");
    expect(addMonthsToDate("2026-01-31", 1)).toBe("2026-02-28");
    expect(addMonthsToDate("2027-12-15", 2)).toBe("2028-02-15");
  });

  it("validates dates", () => {
    expect(isValidIsoDate("2026-02-29")).toBe(false);
    expect(isValidIsoDate("2028-02-29")).toBe(true);
  });
});
