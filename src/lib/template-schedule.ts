export type Frequency =
  | "none"
  | "weekly"
  | "biweekly"
  | "monthly"
  | "quarterly"
  | "semiannual"
  | "yearly";

export const FREQUENCIES: Frequency[] = [
  "none",
  "weekly",
  "biweekly",
  "monthly",
  "quarterly",
  "semiannual",
  "yearly",
];

export const FREQUENCY_LABELS: Record<Frequency, string> = {
  none: "No schedule",
  weekly: "Weekly",
  biweekly: "Every 2 weeks",
  monthly: "Monthly",
  quarterly: "Quarterly",
  semiannual: "Every 6 months",
  yearly: "Yearly",
};

/**
 * How far one occurrence is from the next. Week-based steps advance by whole
 * days; the rest advance by months, which is what keeps a month-end anchor from
 * drifting backwards.
 */
const STEP: Record<Exclude<Frequency, "none">, { days?: number; months?: number }> =
  {
    weekly: { days: 7 },
    biweekly: { days: 14 },
    monthly: { months: 1 },
    quarterly: { months: 3 },
    semiannual: { months: 6 },
    yearly: { months: 12 },
  };

function parseISO(value: string) {
  const [y, m, d] = value.split("-").map(Number);
  return { y, m, d };
}

function fmt(y: number, m: number, d: number) {
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

function daysInMonth(year: number, month1: number) {
  // month1 is 1-based; day 0 of the next month is the last day of this one.
  return new Date(year, month1, 0).getDate();
}

// The nth occurrence (n >= 0) counting from the anchor. Computed from the anchor
// (not the previous occurrence) so monthly/yearly dates never drift — e.g. a
// Jan 31 monthly anchor yields Feb 28/29 then Mar 31, not Mar 28.
export function occurrenceFromAnchor(
  anchorDate: string,
  frequency: Frequency,
  n: number,
): string {
  if (frequency === "none") return anchorDate;
  const { y, m, d } = parseISO(anchorDate);
  const step = STEP[frequency];

  if (step.days) {
    // Day math in UTC avoids DST edge cases.
    const dt = new Date(Date.UTC(y, m - 1, d) + n * step.days * 86_400_000);
    return fmt(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
  }

  const monthIndex = m - 1 + n * (step.months ?? 0);
  const ty = y + Math.floor(monthIndex / 12);
  const tm = (((monthIndex % 12) + 12) % 12) + 1;
  // Clamping to the target month's length is what makes a Jan 31 anchor land on
  // Feb 28/29 and then back on Mar 31, rather than walking backwards.
  return fmt(ty, tm, Math.min(d, daysInMonth(ty, tm)));
}

// Occurrence dates that are due to post: on or after the anchor, on or before
// `today`, and strictly after `lastPostedDate` when set. ISO date strings sort
// lexically, so plain comparisons are correct. Capped by `max`.
export function dueOccurrences(params: {
  anchorDate: string;
  frequency: Frequency;
  lastPostedDate?: string | null;
  today: string;
  max?: number;
}): string[] {
  const { anchorDate, frequency, lastPostedDate, today } = params;
  const max = params.max ?? 60;
  if (frequency === "none") return [];

  const result: string[] = [];
  for (let n = 0; n < 5000 && result.length < max; n++) {
    const occ = occurrenceFromAnchor(anchorDate, frequency, n);
    if (occ > today) break;
    if (occ < anchorDate) continue;
    if (lastPostedDate && occ <= lastPostedDate) continue;
    result.push(occ);
  }
  return result;
}
