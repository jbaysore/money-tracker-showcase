import { describe, expect, it } from "vitest";
import {
  findMonthlySpendingAnomalies,
  type SpendingAnomalyInput,
} from "@/lib/financial-health";

let nextId = 1;
function charge(
  category: string,
  amount: number,
  description = category,
  date = "2026-07-10",
): SpendingAnomalyInput {
  return {
    id: nextId++,
    date,
    description,
    category,
    bucket: "Non-Essential",
    amount,
  };
}

function history(category: string, amounts: number[]) {
  return amounts.map((amount) => charge(category, amount, category, "2026-05-10"));
}

describe("findMonthlySpendingAnomalies", () => {
  it("flags a charge far above the category's typical amount", () => {
    const anomalies = findMonthlySpendingAnomalies(
      [charge("Entertainment", 800, "Drone")],
      history("Entertainment", [10, 12, 15]),
      1000,
    );
    expect(anomalies).toHaveLength(1);
    expect(anomalies[0].description).toBe("Drone");
    expect(anomalies[0].typicalAmount).toBe(12);
    expect(anomalies[0].historyCount).toBe(3);
    expect(anomalies[0].excessAmount).toBe(788);
  });

  it("needs at least three historical charges in that category", () => {
    expect(
      findMonthlySpendingAnomalies(
        [charge("Entertainment", 800)],
        history("Entertainment", [10, 12]),
        1000,
      ),
    ).toEqual([]);
  });

  it("needs the charge to be at least 2.5x the median", () => {
    // 29 against a median of 12 is 2.4x — just under the bar.
    expect(
      findMonthlySpendingAnomalies(
        [charge("Entertainment", 29)],
        history("Entertainment", [10, 12, 15]),
        100,
      ),
    ).toEqual([]);
    expect(
      findMonthlySpendingAnomalies(
        [charge("Entertainment", 31)],
        history("Entertainment", [10, 12, 15]),
        100,
      ),
    ).toHaveLength(1);
  });

  it("ignores charges too small to matter against the month's spending", () => {
    // 2.9% of the month is below the 3% floor even though it is 25x the median.
    expect(
      findMonthlySpendingAnomalies(
        [charge("Coffee", 29)],
        history("Coffee", [1, 1, 1.2]),
        1000,
      ),
    ).toEqual([]);
  });

  it("only compares a charge with its own category's history", () => {
    expect(
      findMonthlySpendingAnomalies(
        [charge("Entertainment", 800)],
        history("Groceries", [10, 12, 15]),
        1000,
      ),
    ).toEqual([]);
  });

  it("ranks by how far past the typical charge each one is, and caps the list", () => {
    const anomalies = findMonthlySpendingAnomalies(
      [
        charge("A", 200, "smaller excess"),
        charge("B", 900, "largest excess"),
        charge("C", 500, "middle excess"),
        charge("D", 150, "smallest excess"),
      ],
      [
        ...history("A", [10, 10, 10]),
        ...history("B", [10, 10, 10]),
        ...history("C", [10, 10, 10]),
        ...history("D", [10, 10, 10]),
      ],
      2000,
    );
    expect(anomalies.map((a) => a.description)).toEqual([
      "largest excess",
      "middle excess",
      "smaller excess",
    ]);
  });

  it("reports nothing for a month with no spending", () => {
    expect(
      findMonthlySpendingAnomalies(
        [charge("Entertainment", 800)],
        history("Entertainment", [10, 12, 15]),
        0,
      ),
    ).toEqual([]);
  });

  it("ignores non-positive history when taking the median", () => {
    const anomalies = findMonthlySpendingAnomalies(
      [charge("Entertainment", 500)],
      [...history("Entertainment", [10, 20, 30]), charge("Entertainment", 0)],
      1000,
    );
    expect(anomalies[0].typicalAmount).toBe(20);
  });
});
