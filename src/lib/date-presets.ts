import { toISODate } from "@/lib/date-ranges";

export type DatePreset = { label: string; value: string };

/**
 * Shifts by whole days in *local* time, matching how the rest of the tracker
 * derives dates. Building these from UTC would make a late-evening "Tomorrow"
 * resolve to today.
 */
export function shiftDays(days: number, today = new Date()): string {
  const next = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  next.setDate(next.getDate() + days);
  return toISODate(next);
}

/** Presets for "when should I look at this again" — soon, by definition. */
export function datePresets(today = new Date()): DatePreset[] {
  return [
    { label: "Today", value: shiftDays(0, today) },
    { label: "Tomorrow", value: shiftDays(1, today) },
    { label: "In a week", value: shiftDays(7, today) },
    { label: "In a month", value: shiftDays(30, today) },
  ];
}

/**
 * Presets for when money is expected back or owed. A due date of today is
 * rarely what someone means, so these start a week out.
 */
export function dueDatePresets(today = new Date()): DatePreset[] {
  return [
    { label: "In a week", value: shiftDays(7, today) },
    { label: "In two weeks", value: shiftDays(14, today) },
    { label: "In a month", value: shiftDays(30, today) },
    { label: "In three months", value: shiftDays(90, today) },
  ];
}
