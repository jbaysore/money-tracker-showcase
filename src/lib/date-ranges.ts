export type DateRange = { from: string; to: string };
/** How a preceding period was derived, so callers can describe it accurately. */
export type PrecedingBasis = "month" | "year" | "length";
export type PrecedingRange = DateRange & { basis: PrecedingBasis };
export type DateShortcut = { key: string; label: string; range: DateRange };

// Local calendar date as YYYY-MM-DD. Uses local components (not toISOString,
// which is UTC and can land on the wrong day near midnight).
export function toISODate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function parseISODate(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(year, month - 1, day);
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return null;
  }
  return date;
}

function lastDayOfMonth(year: number, month: number) {
  return new Date(year, month + 1, 0).getDate();
}

function isWholeMonth(start: Date, end: Date) {
  return (
    start.getFullYear() === end.getFullYear() &&
    start.getMonth() === end.getMonth() &&
    start.getDate() === 1 &&
    end.getDate() === lastDayOfMonth(start.getFullYear(), start.getMonth())
  );
}

function isWholeYear(start: Date, end: Date) {
  return (
    start.getFullYear() === end.getFullYear() &&
    start.getMonth() === 0 &&
    start.getDate() === 1 &&
    end.getMonth() === 11 &&
    end.getDate() === 31
  );
}

/**
 * The period immediately before [from, to], for comparing an analysis range
 * with what came before it.
 *
 * A whole calendar month maps to the previous calendar month and a whole year
 * to the previous year, so a 31-day month is compared with a 30-day one rather
 * than with 31 days that reach back into the month before. Any other range
 * falls back to a window of the same length ending the day before `from`,
 * which is the only sensible reading of "before" for an arbitrary span.
 *
 * Returns null when either bound is missing or invalid — an open-ended range
 * has no period before it.
 */
export function precedingRange(
  from: string | undefined,
  to: string | undefined,
): PrecedingRange | null {
  if (!from || !to) return null;
  const start = parseISODate(from);
  const end = parseISODate(to);
  if (!start || !end || end < start) return null;

  if (isWholeYear(start, end)) {
    const year = start.getFullYear() - 1;
    return { from: `${year}-01-01`, to: `${year}-12-31`, basis: "year" };
  }

  if (isWholeMonth(start, end)) {
    const previous = new Date(start.getFullYear(), start.getMonth() - 1, 1);
    const last = lastDayOfMonth(previous.getFullYear(), previous.getMonth());
    return {
      from: toISODate(previous),
      to: toISODate(
        new Date(previous.getFullYear(), previous.getMonth(), last),
      ),
      basis: "month",
    };
  }

  const msPerDay = 24 * 60 * 60 * 1000;
  // Measure at midday so a DST shift inside the range cannot round the day
  // count up or down.
  const noon = (date: Date) =>
    new Date(date.getFullYear(), date.getMonth(), date.getDate(), 12).getTime();
  const days = Math.round((noon(end) - noon(start)) / msPerDay) + 1;

  const previousEnd = new Date(start);
  previousEnd.setDate(previousEnd.getDate() - 1);
  const previousStart = new Date(previousEnd);
  previousStart.setDate(previousStart.getDate() - (days - 1));
  return {
    from: toISODate(previousStart),
    to: toISODate(previousEnd),
    basis: "length",
  };
}

// Quick date-range presets for the transactions filter. `today` is injectable
// for testing. Day math uses the Date constructor so month/year rollovers (and
// leap years, via "day 0 of next month") are handled correctly.
export function dateShortcuts(today: Date = new Date()): DateShortcut[] {
  const year = today.getFullYear();
  const month = today.getMonth();
  const day = today.getDate();
  const todayStr = toISODate(today);

  const firstOfThisMonth = new Date(year, month, 1);
  const lastOfThisMonth = new Date(year, month + 1, 0);
  const firstOfLastMonth = new Date(year, month - 1, 1);
  const lastOfLastMonth = new Date(year, month, 0);
  // Inclusive 30-day window: today plus the 29 days before it.
  const thirtyDaysAgo = new Date(year, month, day - 29);
  const firstOfYear = new Date(year, 0, 1);

  return [
    {
      key: "this-month",
      label: "This Month",
      range: { from: toISODate(firstOfThisMonth), to: toISODate(lastOfThisMonth) },
    },
    {
      key: "last-month",
      label: "Last Month",
      range: { from: toISODate(firstOfLastMonth), to: toISODate(lastOfLastMonth) },
    },
    {
      key: "last-30-days",
      label: "Last 30 Days",
      range: { from: toISODate(thirtyDaysAgo), to: todayStr },
    },
    {
      key: "year-to-date",
      label: "Year to Date",
      range: { from: toISODate(firstOfYear), to: todayStr },
    },
  ];
}
