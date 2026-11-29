import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import {
  subscriptionDecisions,
  subscriptionDecisionStatuses,
  type SubscriptionDecisionStatus,
} from "@/lib/db/schema";
import { listExcludedCategories } from "@/lib/exclusions";
import { listManualSubscriptionsAsReviewed } from "@/lib/manual-subscriptions";
import {
  cadenceOptions,
  detectRecurringExpenses,
  type RecurringCadence,
} from "@/lib/recurring-detection";
import {
  applySubscriptionDecisions,
  groupReviewedRecurringExpenses,
  mergeManualOverDetected,
  type SubscriptionDecisionInput,
} from "@/lib/subscription-decisions";
import { listTransactions } from "@/lib/transactions";

/** Detection itself stays derived: it never reads or writes decision state. */
export function listDetectedRecurringExpenses() {
  const excluded = new Set(listExcludedCategories());
  const spending = listTransactions({ entryType: "spending" }).filter(
    (row) => !excluded.has(row.category),
  );
  return detectRecurringExpenses(spending);
}

function toDecisionInput(row: {
  identifier: string;
  status: string;
  displayName: string | null;
  cadence: string | null;
  typicalAmount: string | null;
  notes: string;
}): SubscriptionDecisionInput {
  const amount = row.typicalAmount == null ? null : Number(row.typicalAmount);
  return {
    identifier: row.identifier,
    status: row.status === "dismissed" ? "dismissed" : "confirmed",
    displayName: row.displayName,
    cadence: (row.cadence as RecurringCadence | null) ?? null,
    typicalAmount: amount != null && Number.isFinite(amount) ? amount : null,
    notes: row.notes,
  };
}

export function listSubscriptionDecisions(): SubscriptionDecisionInput[] {
  return getDb()
    .select()
    .from(subscriptionDecisions)
    .all()
    .map(toDecisionInput);
}

/**
 * Detection plus the user's verdicts plus anything entered by hand, grouped
 * for the Subscriptions page. Manual entries go through the same grouping, so
 * they are totalled and sectioned exactly like detected ones.
 */
export function listReviewedRecurringExpenses() {
  const reviewed = applySubscriptionDecisions(
    listDetectedRecurringExpenses(),
    listSubscriptionDecisions(),
  );
  // A manual entry and a detected pattern can cover the same charges once the
  // pattern crosses detection's three-charge threshold. Merging first keeps
  // that from being counted twice.
  return groupReviewedRecurringExpenses(
    mergeManualOverDetected(listManualSubscriptionsAsReviewed(), reviewed),
  );
}

function cleanText(value: unknown, label: string, max: number) {
  const cleaned = String(value ?? "").trim();
  if (cleaned.length > max) {
    throw new Error(`${label} must be ${max} characters or fewer.`);
  }
  return cleaned;
}

function cleanAmount(value: unknown) {
  const raw = String(value ?? "").trim();
  if (!raw) return null;
  if (!/^\d+(\.\d{1,2})?$/.test(raw) || Number(raw) <= 0) {
    throw new Error("Charge must be a positive amount.");
  }
  return raw;
}

function cleanCadence(value: unknown) {
  const raw = String(value ?? "").trim();
  if (!raw) return null;
  const allowed = cadenceOptions().map((option) => option.key);
  if (!allowed.includes(raw as RecurringCadence)) {
    throw new Error("Choose a valid cadence.");
  }
  return raw;
}

export type SubscriptionDecisionUpdate = {
  identifier: string;
  status: SubscriptionDecisionStatus;
  displayName?: unknown;
  cadence?: unknown;
  typicalAmount?: unknown;
  notes?: unknown;
};

/**
 * Records a verdict, replacing any previous one for the same pattern. Blank
 * override fields clear back to what detection inferred, so a correction can be
 * undone without deleting the verdict.
 */
export function saveSubscriptionDecision(raw: SubscriptionDecisionUpdate) {
  const identifier = cleanText(raw.identifier, "Pattern", 200);
  if (!identifier) throw new Error("Pattern is required.");
  if (!subscriptionDecisionStatuses.includes(raw.status)) {
    throw new Error("Unknown decision.");
  }
  const values = {
    identifier,
    status: raw.status,
    displayName: cleanText(raw.displayName, "Name", 120) || null,
    cadence: cleanCadence(raw.cadence),
    typicalAmount: cleanAmount(raw.typicalAmount),
    notes: cleanText(raw.notes, "Notes", 1000),
  };

  getDb()
    .insert(subscriptionDecisions)
    .values(values)
    .onConflictDoUpdate({
      target: subscriptionDecisions.identifier,
      set: {
        status: values.status,
        displayName: values.displayName,
        cadence: values.cadence,
        typicalAmount: values.typicalAmount,
        notes: values.notes,
        updatedAt: new Date().toISOString().slice(0, 19).replace("T", " "),
      },
    })
    .run();
}

/** Clears a verdict so the pattern goes back to being a plain suggestion. */
export function clearSubscriptionDecision(identifier: string) {
  const cleaned = cleanText(identifier, "Pattern", 200);
  if (!cleaned) throw new Error("Pattern is required.");
  getDb()
    .delete(subscriptionDecisions)
    .where(eq(subscriptionDecisions.identifier, cleaned))
    .run();
}
