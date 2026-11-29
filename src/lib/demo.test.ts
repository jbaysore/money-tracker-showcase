/**
 * Pure demo helpers — safe for vitest (no DB).
 */
import { afterEach, describe, expect, it } from "vitest";
import {
  demoCspFrameAncestorsHeader,
  demoExchangeRate,
  isDemoMode,
} from "./demo";

describe("demo helpers", () => {
  const prev = process.env.MONEY_TRACKER_DEMO;
  afterEach(() => {
    if (prev === undefined) delete process.env.MONEY_TRACKER_DEMO;
    else process.env.MONEY_TRACKER_DEMO = prev;
  });

  it("isDemoMode follows MONEY_TRACKER_DEMO", () => {
    delete process.env.MONEY_TRACKER_DEMO;
    expect(isDemoMode()).toBe(false);
    process.env.MONEY_TRACKER_DEMO = "1";
    expect(isDemoMode()).toBe(true);
  });

  it("CSP frame-ancestors lists Hub and local Hub origins", () => {
    const header = demoCspFrameAncestorsHeader();
    expect(header).toContain("frame-ancestors");
    expect(header).toContain("'self'");
    expect(header).toContain("https://demo.example");
    expect(header).toContain("http://127.0.0.1:3850");
    expect(header).toContain("http://localhost:3850");
  });

  it("stubs a known FX pair and rejects unknown ones", () => {
    expect(demoExchangeRate("USD", "USD").rate).toBe(1);
    expect(demoExchangeRate("USD", "EUR").rate).toBeGreaterThan(0);
    expect(() => demoExchangeRate("USD", "ZZZ")).toThrow(/no stubbed rate/);
  });
});
