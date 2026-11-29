import { describe, expect, it } from "vitest";
import {
  baseCurrencySettings,
  convertToDisplay,
  DEFAULT_CURRENCY_SETTINGS,
  formatCurrency,
  formatExchangeRate,
  isConvertedDisplay,
  MAX_EXCHANGE_RATE,
  normalizeCurrencySettings,
  normalizeExchangeRate,
} from "@/lib/currency";

const usdToEur = normalizeCurrencySettings({
  currency: "EUR",
  locale: "en-US",
  baseCurrency: "USD",
  rate: 0.5,
  rateDate: "2026-07-29",
  rateSource: "auto",
});

describe("normalizeCurrencySettings", () => {
  it("defaults to an unconverted USD display", () => {
    const settings = normalizeCurrencySettings({ currency: "USD", locale: "en-US" });
    expect(settings.baseCurrency).toBe("USD");
    expect(settings.rate).toBe(1);
    expect(settings.rateSource).toBe("manual");
    expect(isConvertedDisplay(settings)).toBe(false);
  });

  it("forces a rate of 1 when display and stored currency match", () => {
    const settings = normalizeCurrencySettings({
      currency: "USD",
      locale: "en-US",
      baseCurrency: "USD",
      rate: 0.5,
      rateDate: "2026-07-29",
    });
    expect(settings.rate).toBe(1);
    expect(settings.rateDate).toBeNull();
  });

  it("keeps the rate and its date for a real pair", () => {
    expect(usdToEur.rate).toBe(0.5);
    expect(usdToEur.rateDate).toBe("2026-07-29");
    expect(isConvertedDisplay(usdToEur)).toBe(true);
  });

  it("rejects an unusable stored-amount currency", () => {
    expect(() =>
      normalizeCurrencySettings({ currency: "EUR", locale: "en-US", baseCurrency: "XX" }),
    ).toThrow(/three-letter ISO code/);
  });

  it("ignores a malformed rate date rather than failing the whole save", () => {
    const settings = normalizeCurrencySettings({
      currency: "EUR",
      locale: "en-US",
      baseCurrency: "USD",
      rate: 0.9,
      rateDate: "yesterday",
    });
    expect(settings.rateDate).toBeNull();
  });
});

describe("normalizeExchangeRate", () => {
  it("accepts decimal strings", () => {
    expect(normalizeExchangeRate("0.9182")).toBe(0.9182);
  });

  it("accepts high-unit currencies", () => {
    expect(normalizeExchangeRate(16250)).toBe(16250);
  });

  it("rejects zero, negatives, junk, and absurd values", () => {
    expect(() => normalizeExchangeRate(0)).toThrow();
    expect(() => normalizeExchangeRate(-1)).toThrow();
    expect(() => normalizeExchangeRate("abc")).toThrow();
    expect(() => normalizeExchangeRate(MAX_EXCHANGE_RATE * 10)).toThrow();
  });
});

describe("convertToDisplay", () => {
  it("passes stored amounts through untouched when not converting", () => {
    expect(convertToDisplay("1234.56", DEFAULT_CURRENCY_SETTINGS)).toBe(1234.56);
  });

  it("applies the rate when converting", () => {
    expect(convertToDisplay("1234.56", usdToEur)).toBeCloseTo(617.28, 10);
  });

  it("treats unparsable input as zero, matching formatCurrency", () => {
    expect(convertToDisplay("", usdToEur)).toBe(0);
  });
});

describe("formatCurrency", () => {
  it("relabels and converts, leaving the stored value alone", () => {
    const stored = "1234.56";
    expect(formatCurrency(stored, DEFAULT_CURRENCY_SETTINGS)).toBe("$1,235");
    expect(formatCurrency(stored, usdToEur)).toBe("€617");
    expect(stored).toBe("1234.56");
  });

  it("applies the compact whole-unit threshold to the converted figure", () => {
    // 150 USD converts to 75 EUR, which is below the 100 minor-unit threshold
    // and so keeps its cents.
    expect(formatCurrency(150, usdToEur)).toBe("€75.00");
    expect(formatCurrency(150, DEFAULT_CURRENCY_SETTINGS)).toBe("$150");
  });

  it("never renders negative zero", () => {
    expect(formatCurrency(-0, usdToEur)).toBe("€0.00");
  });
});

describe("baseCurrencySettings", () => {
  it("returns an unconverted view for money inputs", () => {
    const base = baseCurrencySettings(usdToEur);
    expect(base.currency).toBe("USD");
    expect(base.rate).toBe(1);
    expect(formatCurrency(150, base)).toBe("$150");
  });

  it("is a no-op when nothing is converted", () => {
    expect(baseCurrencySettings(DEFAULT_CURRENCY_SETTINGS)).toBe(DEFAULT_CURRENCY_SETTINGS);
  });
});

describe("formatExchangeRate", () => {
  it("reads as a rate line", () => {
    expect(formatExchangeRate(usdToEur)).toBe("1 USD = 0.5 EUR");
  });
});
