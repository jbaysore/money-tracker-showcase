import { describe, expect, it } from "vitest";
import {
  bucketMixRole,
  buildBucketMixTrend,
  buildRollingTrend,
  calculateSavingsRate,
  compareAmounts,
  compareBucketMix,
  compareSavingsRates,
  compareSpendingRows,
  rankSpendingChangeDrivers,
} from "@/lib/comparisons";

function row(key: string, income: number, spending: number) {
  return { key, income, spending };
}

describe("compareAmounts", () => {
  it("reports the change and its share of the prior value", () => {
    expect(compareAmounts(120, 100)).toEqual({
      current: 120,
      previous: 100,
      change: 20,
      percentChange: 0.2,
    });
  });

  it("has no percentage when the prior period was zero", () => {
    // The dashboard renders this case as "New" rather than an infinite percent.
    expect(compareAmounts(50, 0).percentChange).toBeNull();
    expect(compareAmounts(0, 0).percentChange).toBeNull();
  });

  it("measures against the absolute prior value, so a negative baseline still reads as an improvement", () => {
    const comparison = compareAmounts(-50, -100);
    expect(comparison.change).toBe(50);
    expect(comparison.percentChange).toBe(0.5);
  });

  it("treats floating point dust as no change", () => {
    expect(compareAmounts(0.1 + 0.2, 0.3).change).toBe(0);
  });
});

describe("compareSpendingRows", () => {
  it("keeps keys found in either period", () => {
    const rows = compareSpendingRows(
      [row("Rent", 0, 100)],
      [row("Golf", 0, 50)],
    );
    expect(rows.map((r) => r.key)).toEqual(["Rent", "Golf"]);
    expect(rows.find((r) => r.key === "Golf")?.current).toBe(0);
  });

  it("omits rows that only ever carried income", () => {
    const rows = compareSpendingRows(
      [row("Salary", 1000, 0), row("Rent", 0, 100)],
      [row("Salary", 900, 0)],
    );
    expect(rows.map((r) => r.key)).toEqual(["Rent"]);
  });

  it("orders by the larger of the two periods", () => {
    const rows = compareSpendingRows(
      [row("Small", 0, 5), row("Big", 0, 500)],
      [row("Gone", 0, 900)],
    );
    expect(rows.map((r) => r.key)).toEqual(["Gone", "Big", "Small"]);
  });
});

describe("rankSpendingChangeDrivers", () => {
  const drivers = rankSpendingChangeDrivers(
    compareSpendingRows(
      [row("Up", 0, 300), row("Down", 0, 20), row("Same", 0, 40)],
      [row("Up", 0, 100), row("Down", 0, 120), row("Same", 0, 40)],
    ),
  );

  it("ranks increases largest first and decreases largest reduction first", () => {
    expect(drivers.increases.map((r) => r.key)).toEqual(["Up"]);
    expect(drivers.decreases.map((r) => r.key)).toEqual(["Down"]);
  });

  it("reports gross amounts added and removed, not just the net", () => {
    expect(drivers.increaseTotal).toBe(200);
    expect(drivers.decreaseTotal).toBe(100);
    expect(drivers.netChange).toBe(100);
  });

  it("leaves out categories that did not move", () => {
    const keys = [...drivers.increases, ...drivers.decreases].map((r) => r.key);
    expect(keys).not.toContain("Same");
  });

  it("keeps offsetting movements visible when the net change is zero", () => {
    const offsetting = rankSpendingChangeDrivers(
      compareSpendingRows(
        [row("Up", 0, 200), row("Down", 0, 0)],
        [row("Up", 0, 100), row("Down", 0, 100)],
      ),
    );
    expect(offsetting.netChange).toBe(0);
    expect(offsetting.increaseTotal).toBe(100);
    expect(offsetting.decreaseTotal).toBe(100);
  });
});

describe("calculateSavingsRate", () => {
  it("is the share of income left after spending", () => {
    expect(calculateSavingsRate(1000, 750)).toBe(0.25);
  });

  it("goes negative when spending exceeds income", () => {
    expect(calculateSavingsRate(100, 150)).toBe(-0.5);
  });

  it("is unavailable without positive income", () => {
    expect(calculateSavingsRate(0, 100)).toBeNull();
    expect(calculateSavingsRate(-5, 100)).toBeNull();
  });
});

describe("compareSavingsRates", () => {
  it("expresses the change as a difference between the two rates", () => {
    const comparison = compareSavingsRates(
      { income: 1000, spending: 500 },
      { income: 1000, spending: 750 },
    );
    expect(comparison.current).toBe(0.5);
    expect(comparison.previous).toBe(0.25);
    // 25 percentage points, not a 100% increase.
    expect(comparison.change).toBe(0.25);
  });

  it("has no change when either period lacks income", () => {
    expect(
      compareSavingsRates(
        { income: 0, spending: 100 },
        { income: 1000, spending: 500 },
      ).change,
    ).toBeNull();
  });
});

describe("bucketMixRole", () => {
  it("recognises essential names", () => {
    for (const name of ["Essential", "essential", "Needs", "need", "necessities"]) {
      expect(bucketMixRole(name)).toBe("essential");
    }
  });

  it("recognises discretionary names", () => {
    for (const name of [
      "Non-Essential",
      "non essential",
      "nonessential",
      "Discretionary",
      "Wants",
      "Waste",
    ]) {
      expect(bucketMixRole(name)).toBe("discretionary");
    }
  });

  it("leaves custom buckets visible instead of guessing a side", () => {
    expect(bucketMixRole("Income")).toBe("other");
    expect(bucketMixRole("Sinking fund")).toBe("other");
  });
});

describe("compareBucketMix", () => {
  const mix = compareBucketMix(
    [row("Essential", 0, 600), row("Non-Essential", 0, 400)],
    [row("Essential", 0, 800), row("Non-Essential", 0, 200)],
  );

  it("expresses each bucket as a share of that period's spending", () => {
    const essential = mix.rows.find((r) => r.key === "Essential");
    expect(essential?.currentShare).toBeCloseTo(0.6, 10);
    expect(essential?.previousShare).toBeCloseTo(0.8, 10);
    expect(essential?.shareChange).toBeCloseTo(-0.2, 10);
  });

  it("totals the shares of a period to one", () => {
    const total = mix.rows.reduce((sum, r) => sum + r.currentShare, 0);
    expect(total).toBeCloseTo(1, 10);
  });

  it("rolls buckets up into essential, discretionary and other", () => {
    const roles = Object.fromEntries(mix.roles.map((r) => [r.role, r.current]));
    expect(roles.essential).toBe(600);
    expect(roles.discretionary).toBe(400);
    expect(roles.other).toBe(0);
  });

  it("drops buckets with no spending in either period", () => {
    const withEmpty = compareBucketMix(
      [row("Essential", 0, 100), row("Unused", 0, 0)],
      [row("Essential", 0, 100)],
    );
    expect(withEmpty.rows.map((r) => r.key)).toEqual(["Essential"]);
  });

  it("reports zero shares rather than dividing by an empty period", () => {
    const empty = compareBucketMix([], [row("Essential", 0, 100)]);
    expect(empty.currentTotal).toBe(0);
    expect(empty.rows[0].currentShare).toBe(0);
    expect(empty.rows[0].previousShare).toBe(1);
  });
});

describe("buildBucketMixTrend", () => {
  it("fills requested months and buckets so the bars share one legend", () => {
    const trend = buildBucketMixTrend(
      [{ key: "2026-02", bucket: "Essential", spending: 100 }],
      ["2026-01", "2026-02"],
      ["Essential", "Non-Essential"],
    );
    expect(trend.map((point) => point.key)).toEqual(["2026-01", "2026-02"]);
    expect(trend[0].total).toBe(0);
    expect(trend[0].buckets.map((b) => b.key)).toEqual([
      "Essential",
      "Non-Essential",
    ]);
    expect(trend[0].buckets.every((b) => b.share === 0)).toBe(true);
    expect(trend[1].buckets[0].share).toBe(1);
  });
});

describe("buildRollingTrend", () => {
  it("fills months with no data and marks their savings rate unavailable", () => {
    const trend = buildRollingTrend(
      [row("2026-02", 1000, 500)],
      ["2026-01", "2026-02"],
    );
    expect(trend[0]).toEqual({
      key: "2026-01",
      income: 0,
      spending: 0,
      net: 0,
      savingsRate: null,
    });
    expect(trend[1].net).toBe(500);
    expect(trend[1].savingsRate).toBe(0.5);
  });

  it("distinguishes a month with no income from a month with no data", () => {
    const trend = buildRollingTrend([row("2026-01", 0, 200)], ["2026-01"]);
    expect(trend[0].spending).toBe(200);
    expect(trend[0].savingsRate).toBeNull();
  });
});
