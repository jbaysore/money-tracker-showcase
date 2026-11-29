import { describe, expect, it } from "vitest";
import {
  entryAmountFromStorage,
  isLiabilityType,
  netWorthTotals,
  parseAccountType,
  storageAmountFromEntry,
  storageAmountFromParsed,
} from "@/lib/net-worth-core";

describe("parseAccountType", () => {
  it("maps Excel type labels onto the closed set", () => {
    expect(parseAccountType("Cash")).toBe("cash");
    expect(parseAccountType("Investment")).toBe("investment");
    expect(parseAccountType("Retirement")).toBe("retirement");
    expect(parseAccountType("Liability")).toBe("liability");
    expect(parseAccountType("debts")).toBe("liability");
    expect(parseAccountType("Mystery")).toBe("other");
  });
});

describe("storageAmountFromParsed", () => {
  it("negates a positive liability so net worth can sum every line", () => {
    expect(storageAmountFromParsed("liability", 2371.7)).toBe("-2371.70");
  });

  it("keeps an already-negative liability", () => {
    expect(storageAmountFromParsed("liability", -2371.7)).toBe("-2371.70");
  });

  it("leaves asset amounts signed as parsed", () => {
    expect(storageAmountFromParsed("cash", 2751.35)).toBe("2751.35");
    expect(storageAmountFromParsed("cash", 0)).toBe("0.00");
  });
});

describe("entry round-trip", () => {
  it("lets the form collect a positive amount owed for liabilities", () => {
    expect(storageAmountFromEntry("liability", "2371.70")).toBe("-2371.70");
    expect(entryAmountFromStorage("liability", "-2371.70")).toBe("2371.70");
  });

  it("rejects a typed minus on a liability field", () => {
    expect(() => storageAmountFromEntry("liability", "-10")).toThrow(
      /positive number/,
    );
  });

  it("stores asset overdrafts as negative without flipping on display", () => {
    expect(storageAmountFromEntry("cash", "-12.50")).toBe("-12.50");
    expect(entryAmountFromStorage("cash", "-12.50")).toBe("-12.50");
  });
});

describe("netWorthTotals", () => {
  it("computes assets minus debts rather than adding a negative liability", () => {
    const totals = netWorthTotals([
      { type: "cash", amount: "19879.14" },
      { type: "liability", amount: "-3638.00" },
    ]);
    expect(totals.assets).toBe(19879.14);
    expect(totals.liabilities).toBe(-3638);
    expect(totals.netWorth).toBe(16241.14);
  });

  it("treats a zero real-estate line as an asset of zero", () => {
    const totals = netWorthTotals([
      { type: "investment", amount: "0" },
      { type: "retirement", amount: "100.00" },
    ]);
    expect(totals.assets).toBe(100);
    expect(totals.liabilities).toBe(0);
    expect(totals.netWorth).toBe(100);
  });
});
