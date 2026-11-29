import { describe, expect, it } from "vitest";
import {
  detectRecurringExpenses,
  recurringDescriptionIdentifier,
  type RecurringDetectionInput,
} from "@/lib/recurring-detection";

let nextId = 1;

/** A monthly series on the 15th, priced by the amounts given, one per month. */
function monthlySeries(
  description: string,
  amounts: number[],
  options: { startYear?: number; startMonth?: number; category?: string } = {},
): RecurringDetectionInput[] {
  const startYear = options.startYear ?? 2025;
  const startMonth = options.startMonth ?? 1;
  return amounts.map((amount, index) => {
    const monthIndex = startMonth - 1 + index;
    const year = startYear + Math.floor(monthIndex / 12);
    const month = (monthIndex % 12) + 1;
    return {
      id: nextId++,
      date: `${year}-${String(month).padStart(2, "0")}-15`,
      description,
      category: options.category ?? "Subscription",
      bucket: "Non-Essential",
      amount: amount.toFixed(2),
    };
  });
}

function repeat(value: number, times: number) {
  return Array.from({ length: times }, () => value);
}

function detect(rows: RecurringDetectionInput[], description: string) {
  const identifier = recurringDescriptionIdentifier(description);
  return detectRecurringExpenses(rows).find(
    (candidate) => candidate.identifier === identifier,
  );
}

describe("recurringDescriptionIdentifier", () => {
  it("drops payment noise and reference numbers so a merchant groups with itself", () => {
    expect(recurringDescriptionIdentifier("VISA DEBIT Netflix 998211")).toBe(
      "netflix",
    );
  });

  it("keeps distinct merchants distinct", () => {
    expect(recurringDescriptionIdentifier("Amazon Prime Membership")).not.toBe(
      recurringDescriptionIdentifier("Amazon Prime Movie"),
    );
  });
});

describe("detectRecurringExpenses amount stability", () => {
  it("detects a subscription that never changes price", () => {
    const rows = monthlySeries("Netflix", repeat(15.49, 8));
    const found = detect(rows, "Netflix");
    expect(found?.amountStability).toBe("fixed");
    expect(found?.priceLevels).toBe(1);
    expect(found?.typicalAmount).toBeCloseTo(15.49, 2);
    expect(found?.monthlyCost).toBeCloseTo(15.49, 2);
  });

  it("detects a subscription whose price rose in steps", () => {
    // The shape that went undetected: a long run at one price, then increases.
    const rows = monthlySeries("Spotify", [
      ...repeat(5.99, 12),
      ...repeat(11.99, 3),
      ...repeat(13.51, 2),
    ]);
    const found = detect(rows, "Spotify");
    expect(found).toBeDefined();
    expect(found?.amountStability).toBe("fixed");
    expect(found?.priceLevels).toBe(3);
  });

  it("projects cost from the current price, not the whole price history", () => {
    const rows = monthlySeries("Spotify", [
      ...repeat(5.99, 12),
      ...repeat(11.99, 3),
      ...repeat(13.51, 2),
    ]);
    const found = detect(rows, "Spotify");
    // The old median would have said 5.99 — a price this subscription left behind.
    expect(found?.typicalAmount).toBeCloseTo(13.51, 2);
    expect(found?.monthlyCost).toBeCloseTo(13.51, 2);
    expect(found?.annualCost).toBeCloseTo(13.51 * 12, 2);
  });

  it("treats a stepped price as a subscription, not a variable bill", () => {
    const rows = monthlySeries("Spotify", [
      ...repeat(5.99, 12),
      ...repeat(11.99, 3),
      ...repeat(13.51, 2),
    ]);
    expect(detect(rows, "Spotify")?.likelySubscription).toBe(true);
  });

  it("handles a single price change", () => {
    const rows = monthlySeries("Hulu", [...repeat(7.99, 6), ...repeat(9.99, 5)]);
    const found = detect(rows, "Hulu");
    expect(found?.amountStability).toBe("fixed");
    expect(found?.priceLevels).toBe(2);
    expect(found?.typicalAmount).toBeCloseTo(9.99, 2);
  });

  it("still reports a bill that changes every month as variable", () => {
    const rows = monthlySeries(
      "Electricity",
      [104, 62, 71, 118, 55, 96, 83, 130],
      { category: "Electricity" },
    );
    const found = detect(rows, "Electricity");
    expect(found?.amountStability).toBe("variable");
    expect(found?.priceLevels).toBeGreaterThan(3);
  });

  it("reads through a one-off charge the series returns from", () => {
    // The real shape that hid Spotify: one stray charge mid-run at a price the
    // series immediately goes back to. It is an outlier, not two revisions.
    const rows = monthlySeries("Spotify", [
      ...repeat(5.99, 8),
      11.99,
      ...repeat(5.99, 12),
      ...repeat(11.99, 2),
      ...repeat(13.51, 2),
    ]);
    const found = detect(rows, "Spotify");
    expect(found).toBeDefined();
    expect(found?.amountStability).toBe("fixed");
    expect(found?.priceLevels).toBe(3);
    expect(found?.typicalAmount).toBeCloseTo(13.51, 2);
  });

  it("does not call a price a step until it has held for more than one charge", () => {
    // A single charge at a new price could be a one-off, so it must not become
    // the projected cost.
    const rows = monthlySeries("Dropbox", [...repeat(9.99, 10), 19.99]);
    const found = detect(rows, "Dropbox");
    expect(found?.typicalAmount).not.toBeCloseTo(19.99, 2);
  });

  it("rejects a price that drifts a little every month", () => {
    // Each step is inside the tolerance but the series wanders far overall, so
    // it is not a fixed price.
    const rows = monthlySeries("Creeping", [
      10, 10.7, 11.4, 12.1, 12.8, 13.5, 14.2, 14.9, 15.6, 16.3,
    ]);
    expect(detect(rows, "Creeping")?.amountStability).not.toBe("fixed");
  });

  it("needs at least three charges before reporting anything", () => {
    const rows = monthlySeries("Twice", repeat(4.99, 2));
    expect(detect(rows, "Twice")).toBeUndefined();
  });
});

describe("detectRecurringExpenses cadence and activity", () => {
  it("marks a pattern past once it has gone well beyond its cadence", () => {
    const stale = monthlySeries("Gym", repeat(15, 5), { startMonth: 1 });
    const current = monthlySeries("Groceries", repeat(50, 4), {
      startMonth: 8,
      category: "Groceries",
    });
    const found = detect([...stale, ...current], "Gym");
    expect(found?.active).toBe(false);
  });

  it("tolerates an occasional skipped month", () => {
    const rows = monthlySeries("Patreon", repeat(5, 8));
    rows.splice(3, 1);
    expect(detect(rows, "Patreon")?.cadence).toBe("monthly");
  });

  it("ignores rent-like descriptions when picking likely subscriptions", () => {
    const rows = monthlySeries("Rent", repeat(900, 6), { category: "Rent" });
    const found = detect(rows, "Rent");
    expect(found?.amountStability).toBe("fixed");
    expect(found?.likelySubscription).toBe(false);
  });
});
