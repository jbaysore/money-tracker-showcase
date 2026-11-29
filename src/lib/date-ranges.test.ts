import { describe, expect, it } from "vitest";
import { precedingRange } from "@/lib/date-ranges";

describe("precedingRange", () => {
  it("maps a calendar month onto the month before it", () => {
    expect(precedingRange("2026-07-01", "2026-07-31")).toEqual({
      from: "2026-06-01",
      to: "2026-06-30",
      basis: "month",
    });
  });

  it("reports which basis it used, so callers can describe it", () => {
    expect(precedingRange("2026-07-01", "2026-07-31")?.basis).toBe("month");
    expect(precedingRange("2026-01-01", "2026-12-31")?.basis).toBe("year");
    expect(precedingRange("2026-07-11", "2026-07-20")?.basis).toBe("length");
  });

  it("compares whole months as calendar months, not equal day counts", () => {
    // A 31-day March is compared with a 28-day February, not with 31 days
    // reaching back into January.
    expect(precedingRange("2026-03-01", "2026-03-31")).toEqual({
      from: "2026-02-01",
      to: "2026-02-28",
      basis: "month",
    });
  });

  it("falls back to an equal-length window for an arbitrary range", () => {
    expect(precedingRange("2026-07-11", "2026-07-20")).toEqual({
      from: "2026-07-01",
      to: "2026-07-10",
      basis: "length",
    });
  });

  it("treats a partial month as an arbitrary range", () => {
    expect(precedingRange("2026-07-01", "2026-07-30")).toEqual({
      from: "2026-06-01",
      to: "2026-06-30",
      basis: "length",
    });
  });

  it("maps a calendar year onto the year before it", () => {
    expect(precedingRange("2026-01-01", "2026-12-31")).toEqual({
      from: "2025-01-01",
      to: "2025-12-31",
      basis: "year",
    });
  });

  it("handles a single day", () => {
    expect(precedingRange("2026-07-30", "2026-07-30")).toEqual({
      from: "2026-07-29",
      to: "2026-07-29",
      basis: "length",
    });
  });

  it("crosses a year boundary", () => {
    expect(precedingRange("2026-01-01", "2026-01-31")).toEqual({
      from: "2025-12-01",
      to: "2025-12-31",
      basis: "month",
    });
  });

  it("counts a leap day in the window it spans", () => {
    expect(precedingRange("2028-03-01", "2028-03-05")).toEqual({
      from: "2028-02-25",
      to: "2028-02-29",
      basis: "length",
    });
  });

  it("compares a leap February with the January before it", () => {
    expect(precedingRange("2028-02-01", "2028-02-29")).toEqual({
      from: "2028-01-01",
      to: "2028-01-31",
      basis: "month",
    });
  });

  it("has nothing to compare when a bound is missing or invalid", () => {
    expect(precedingRange(undefined, "2026-07-31")).toBeNull();
    expect(precedingRange("2026-07-01", undefined)).toBeNull();
    expect(precedingRange("", "")).toBeNull();
    expect(precedingRange("2026-13-01", "2026-13-31")).toBeNull();
    expect(precedingRange("2026-02-30", "2026-03-31")).toBeNull();
  });

  it("rejects a backwards range", () => {
    expect(precedingRange("2026-07-31", "2026-07-01")).toBeNull();
  });
});
