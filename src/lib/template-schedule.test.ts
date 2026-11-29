import { describe, expect, it } from "vitest";
import { dueOccurrences, occurrenceFromAnchor } from "@/lib/template-schedule";

describe("occurrenceFromAnchor", () => {
  it("adds whole weeks for a weekly schedule", () => {
    expect(occurrenceFromAnchor("2026-07-01", "weekly", 0)).toBe("2026-07-01");
    expect(occurrenceFromAnchor("2026-07-01", "weekly", 3)).toBe("2026-07-22");
  });

  it("counts months from the anchor so a month-end date never drifts", () => {
    // Computed from the anchor, not the previous occurrence: February shortens
    // the date but March returns to the 31st.
    expect(occurrenceFromAnchor("2025-01-31", "monthly", 1)).toBe("2025-02-28");
    expect(occurrenceFromAnchor("2025-01-31", "monthly", 2)).toBe("2025-03-31");
  });

  it("uses the real length of February in a leap year", () => {
    expect(occurrenceFromAnchor("2024-01-31", "monthly", 1)).toBe("2024-02-29");
  });

  it("rolls a monthly schedule across the year boundary", () => {
    expect(occurrenceFromAnchor("2025-11-15", "monthly", 3)).toBe("2026-02-15");
  });

  it("keeps the anniversary for a yearly schedule, shortening only when needed", () => {
    expect(occurrenceFromAnchor("2026-03-05", "yearly", 2)).toBe("2028-03-05");
    expect(occurrenceFromAnchor("2024-02-29", "yearly", 1)).toBe("2025-02-28");
  });

  it("adds whole fortnights for a biweekly schedule", () => {
    expect(occurrenceFromAnchor("2026-07-01", "biweekly", 1)).toBe("2026-07-15");
    expect(occurrenceFromAnchor("2026-07-01", "biweekly", 3)).toBe("2026-08-12");
  });

  it("steps three months at a time for a quarterly schedule", () => {
    expect(occurrenceFromAnchor("2026-01-15", "quarterly", 1)).toBe("2026-04-15");
    expect(occurrenceFromAnchor("2026-01-15", "quarterly", 4)).toBe("2027-01-15");
  });

  it("steps six months at a time for a semiannual schedule", () => {
    expect(occurrenceFromAnchor("2026-03-31", "semiannual", 1)).toBe("2026-09-30");
    expect(occurrenceFromAnchor("2026-03-31", "semiannual", 2)).toBe("2027-03-31");
  });

  it("keeps month-end anchors from drifting on the longer cadences too", () => {
    // November has 30 days, so the quarterly occurrence shortens — and the next
    // one returns to the 31st rather than staying at the 30th.
    expect(occurrenceFromAnchor("2025-08-31", "quarterly", 1)).toBe("2025-11-30");
    expect(occurrenceFromAnchor("2025-08-31", "quarterly", 2)).toBe("2026-02-28");
    expect(occurrenceFromAnchor("2025-08-31", "quarterly", 4)).toBe("2026-08-31");
  });

  it("returns the anchor itself when there is no schedule", () => {
    expect(occurrenceFromAnchor("2026-07-01", "none", 5)).toBe("2026-07-01");
  });
});

describe("dueOccurrences on the longer cadences", () => {
  it("posts a quarterly schedule only when a quarter has passed", () => {
    expect(
      dueOccurrences({
        anchorDate: "2026-01-15",
        frequency: "quarterly",
        lastPostedDate: null,
        today: "2026-07-30",
      }),
    ).toEqual(["2026-01-15", "2026-04-15", "2026-07-15"]);
  });

  it("posts a biweekly schedule every fortnight", () => {
    expect(
      dueOccurrences({
        anchorDate: "2026-07-01",
        frequency: "biweekly",
        lastPostedDate: "2026-07-15",
        today: "2026-07-30",
      }),
    ).toEqual(["2026-07-29"]);
  });

  it("has nothing due for a semiannual schedule inside its first half-year", () => {
    expect(
      dueOccurrences({
        anchorDate: "2026-08-01",
        frequency: "semiannual",
        lastPostedDate: "2026-08-01",
        today: "2026-11-30",
      }),
    ).toEqual([]);
  });
});

describe("dueOccurrences", () => {
  it("lists every occurrence up to today when nothing has posted", () => {
    expect(
      dueOccurrences({
        anchorDate: "2026-05-01",
        frequency: "monthly",
        today: "2026-07-15",
      }),
    ).toEqual(["2026-05-01", "2026-06-01", "2026-07-01"]);
  });

  it("starts after the last posted date", () => {
    expect(
      dueOccurrences({
        anchorDate: "2026-05-01",
        frequency: "monthly",
        lastPostedDate: "2026-06-01",
        today: "2026-07-15",
      }),
    ).toEqual(["2026-07-01"]);
  });

  it("never returns future occurrences", () => {
    expect(
      dueOccurrences({
        anchorDate: "2026-07-20",
        frequency: "monthly",
        today: "2026-07-15",
      }),
    ).toEqual([]);
  });

  it("includes an occurrence that falls exactly on today", () => {
    expect(
      dueOccurrences({
        anchorDate: "2026-07-15",
        frequency: "weekly",
        today: "2026-07-15",
      }),
    ).toEqual(["2026-07-15"]);
  });

  it("has nothing to post without a schedule", () => {
    expect(
      dueOccurrences({
        anchorDate: "2026-01-01",
        frequency: "none",
        today: "2026-07-15",
      }),
    ).toEqual([]);
  });

  it("caps a long backlog", () => {
    const occurrences = dueOccurrences({
      anchorDate: "2020-01-01",
      frequency: "weekly",
      today: "2026-07-15",
      max: 5,
    });
    expect(occurrences).toHaveLength(5);
    expect(occurrences[0]).toBe("2020-01-01");
  });
});
