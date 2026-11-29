import { describe, expect, it } from "vitest";
import { datePresets, dueDatePresets, shiftDays } from "@/lib/date-presets";

// Local noon: far enough from either midnight that a UTC-based implementation
// would still agree, so the cases below isolate real date math.
const midday = new Date(2026, 6, 30, 12, 0, 0);
// Late local evening in a behind-UTC zone is already the next day in UTC, which
// is exactly where a UTC-based shift goes wrong.
const lateEvening = new Date(2026, 6, 30, 23, 30, 0);

describe("shiftDays", () => {
  it("shifts forward by whole days", () => {
    expect(shiftDays(0, midday)).toBe("2026-07-30");
    expect(shiftDays(1, midday)).toBe("2026-07-31");
    expect(shiftDays(7, midday)).toBe("2026-08-06");
  });

  it("rolls over month and year boundaries", () => {
    expect(shiftDays(2, new Date(2026, 6, 30))).toBe("2026-08-01");
    expect(shiftDays(30, new Date(2026, 11, 15))).toBe("2027-01-14");
  });

  it("handles a leap day", () => {
    expect(shiftDays(1, new Date(2028, 1, 28))).toBe("2028-02-29");
  });

  it("uses local dates, so a late evening 'tomorrow' is not today", () => {
    expect(shiftDays(0, lateEvening)).toBe("2026-07-30");
    expect(shiftDays(1, lateEvening)).toBe("2026-07-31");
  });

  it("shifts backward when given a negative offset", () => {
    expect(shiftDays(-1, midday)).toBe("2026-07-29");
  });
});

describe("datePresets", () => {
  it("offers soon-facing review dates", () => {
    expect(datePresets(midday)).toEqual([
      { label: "Today", value: "2026-07-30" },
      { label: "Tomorrow", value: "2026-07-31" },
      { label: "In a week", value: "2026-08-06" },
      { label: "In a month", value: "2026-08-29" },
    ]);
  });
});

describe("dueDatePresets", () => {
  it("starts a week out, since a due date of today is rarely meant", () => {
    const presets = dueDatePresets(midday);
    expect(presets.map((p) => p.value)).toEqual([
      "2026-08-06",
      "2026-08-13",
      "2026-08-29",
      "2026-10-28",
    ]);
    expect(presets.every((p) => p.value > "2026-07-30")).toBe(true);
  });
});
