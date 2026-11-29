import {
  cadenceLabelFor,
  monthlyCostFor,
  type RecurringCadence,
  type RecurringExpenseCandidate,
} from "@/lib/recurring-detection";
import type { Frequency } from "@/lib/template-schedule";
export type { RecurringCadence };
import type { SubscriptionDecisionStatus } from "@/lib/db/schema";

/** A stored verdict plus corrections, stripped of storage concerns. */
export type SubscriptionDecisionInput = {
  identifier: string;
  status: SubscriptionDecisionStatus;
  displayName: string | null;
  cadence: RecurringCadence | null;
  typicalAmount: number | null;
  notes: string;
};

/**
 * Subscription cadences map one-for-one onto template schedules, so a
 * subscription can offer to post its own future charges. Kept here (rather than
 * inline in the wizard) so adding a cadence without a matching schedule is a
 * compile error rather than a silent fallback.
 */
export const CADENCE_TO_FREQUENCY: Record<RecurringCadence, Frequency> = {
  weekly: "weekly",
  biweekly: "biweekly",
  monthly: "monthly",
  quarterly: "quarterly",
  semiannual: "semiannual",
  annual: "yearly",
};

export type LinkedCharge = {
  id: number;
  date: string;
  description: string;
  category: string;
  bucket: string;
  amount: number;
};

/** A detected pattern after the user's verdict and corrections are applied. */
export type ReviewedRecurringExpense = RecurringExpenseCandidate & {
  status: SubscriptionDecisionStatus | "undecided";
  /** Which displayed fields the user overrode, for labelling the card. */
  revised: {
    displayName: boolean;
    cadence: boolean;
    typicalAmount: boolean;
  };
  notes: string;
  /** Detected from spending history, or entered by hand. */
  source: "detected" | "manual";
  /** Manual entries only: the transactions the user said make this up. */
  manualId?: number;
  linkedCharges?: LinkedCharge[];
  startDate?: string | null;
  endDate?: string | null;
  /**
   * Set when this manual entry displaced a detected pattern over the same
   * charges. Surfaced rather than silently swallowed: detection often saw more
   * charges than the user linked, and that is worth knowing.
   */
  supersededDetection?: { occurrences: number; unlinkedCharges: number };
};

/**
 * Folds stored decisions into detection output.
 *
 * Detection stays the source of truth for evidence — how many charges, over
 * what dates, whether the pattern is still running. The decision governs only
 * what the user can actually judge: whether this is a subscription, and the
 * name, cadence and charge when detection read them wrong. Costs are recomputed
 * from the corrected values so a revision cannot leave the totals stale.
 */
export function applySubscriptionDecisions(
  candidates: RecurringExpenseCandidate[],
  decisions: SubscriptionDecisionInput[],
): ReviewedRecurringExpense[] {
  const byIdentifier = new Map(
    decisions.map((decision) => [decision.identifier, decision]),
  );

  return candidates.map((candidate) => {
    const decision = byIdentifier.get(candidate.identifier);
    if (!decision) {
      return {
        ...candidate,
        status: "undecided" as const,
        revised: { displayName: false, cadence: false, typicalAmount: false },
        notes: "",
        source: "detected" as const,
      };
    }

    const displayName = decision.displayName?.trim() || candidate.displayName;
    const cadence = decision.cadence ?? candidate.cadence;
    const typicalAmount =
      decision.typicalAmount != null && Number.isFinite(decision.typicalAmount)
        ? decision.typicalAmount
        : candidate.typicalAmount;
    const monthlyCost = monthlyCostFor(typicalAmount, cadence);

    return {
      ...candidate,
      displayName,
      cadence,
      cadenceLabel: cadenceLabelFor(cadence),
      typicalAmount,
      monthlyCost,
      annualCost: monthlyCost * 12,
      // A confirmed pattern counts as a subscription whatever detection
      // guessed; a dismissed one never does.
      likelySubscription:
        decision.status === "confirmed"
          ? true
          : decision.status === "dismissed"
            ? false
            : candidate.likelySubscription,
      status: decision.status,
      revised: {
        displayName: displayName !== candidate.displayName,
        cadence: cadence !== candidate.cadence,
        typicalAmount: typicalAmount !== candidate.typicalAmount,
      },
      notes: decision.notes,
      source: "detected" as const,
    };
  });
}

export type ManualSubscriptionRecord = {
  id: number;
  name: string;
  cadence: RecurringCadence;
  startDate: string | null;
  endDate: string | null;
  active: boolean;
  typicalAmount: number | null;
  notes: string;
  charges: LinkedCharge[];
};

function median(values: number[]) {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? sorted[middle]
    : (sorted[middle - 1] + sorted[middle]) / 2;
}

function mode(values: string[]) {
  const counts = new Map<string, number>();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  return (
    [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0] ??
    ""
  );
}

/**
 * Presents a hand-entered subscription in the same shape as a detected one, so
 * the page renders and totals both through one path.
 *
 * Everything measurable comes from the linked transactions — how many charges,
 * over what dates, in which category, and the typical amount when the user did
 * not state one. What the user declares is what no amount of history can settle:
 * the name, the cadence, when it started, and whether it is still running.
 */
export function manualSubscriptionToReviewed(
  record: ManualSubscriptionRecord,
): ReviewedRecurringExpense {
  const charges = [...record.charges].sort((a, b) => a.date.localeCompare(b.date));
  const amounts = charges.map((charge) => charge.amount);
  const typicalAmount = record.typicalAmount ?? median(amounts);
  const monthlyCost = monthlyCostFor(typicalAmount, record.cadence);
  const distinctAmounts = new Set(amounts.map((amount) => amount.toFixed(2)));

  return {
    identifier: `manual:${record.id}`,
    displayName: record.name,
    sampleDescription: charges.at(-1)?.description ?? record.name,
    searchTerm: record.name,
    // Category and bucket describe the linked rows, so they are read from them
    // rather than asked for again.
    category: mode(charges.map((charge) => charge.category)) || "—",
    bucket: mode(charges.map((charge) => charge.bucket)) || "—",
    cadence: record.cadence,
    cadenceLabel: cadenceLabelFor(record.cadence),
    occurrences: charges.length,
    firstDate: record.startDate ?? charges[0]?.date ?? "",
    lastDate: charges.at(-1)?.date ?? "",
    typicalAmount,
    monthlyCost,
    annualCost: monthlyCost * 12,
    amountStability: distinctAmounts.size <= 1 ? "fixed" : "variable",
    priceLevels: distinctAmounts.size,
    confidence: "high",
    confidenceScore: 1,
    // Entering one by hand is itself the confirmation, so it counts from the
    // moment it is saved; "past" is the user's own call, not an overdue check.
    likelySubscription: true,
    active: record.active,
    transactionIds: charges.map((charge) => charge.id),
    status: "confirmed",
    revised: {
      displayName: false,
      cadence: false,
      typicalAmount: record.typicalAmount != null,
    },
    notes: record.notes,
    source: "manual",
    manualId: record.id,
    linkedCharges: charges,
    startDate: record.startDate,
    endDate: record.endDate,
  };
}

/**
 * Removes detected patterns whose charges a manual entry already claims, so a
 * transaction is never counted through two cards.
 *
 * Any overlap is enough: the user saying "this is a subscription, here are its
 * charges" is a more specific statement than a scored guess, so it wins. That
 * can mean detection had spotted charges the user did not link, which the
 * manual entry then reports rather than losing.
 */
export function mergeManualOverDetected(
  manual: ReviewedRecurringExpense[],
  detected: ReviewedRecurringExpense[],
): ReviewedRecurringExpense[] {
  const claimedBy = new Map<number, ReviewedRecurringExpense>();
  for (const entry of manual) {
    for (const charge of entry.linkedCharges ?? []) {
      claimedBy.set(charge.id, entry);
    }
  }
  if (claimedBy.size === 0) return [...manual, ...detected];

  const supersededBy = new Map<
    ReviewedRecurringExpense,
    { occurrences: number; unlinkedCharges: number }
  >();
  const survivors: ReviewedRecurringExpense[] = [];

  for (const candidate of detected) {
    const owners = new Set(
      candidate.transactionIds
        .map((id) => claimedBy.get(id))
        .filter((entry): entry is ReviewedRecurringExpense => entry !== undefined),
    );
    if (owners.size === 0) {
      survivors.push(candidate);
      continue;
    }
    for (const owner of owners) {
      const linked = new Set((owner.linkedCharges ?? []).map((charge) => charge.id));
      const unlinked = candidate.transactionIds.filter((id) => !linked.has(id));
      const previous = supersededBy.get(owner);
      supersededBy.set(owner, {
        occurrences: (previous?.occurrences ?? 0) + candidate.occurrences,
        unlinkedCharges: (previous?.unlinkedCharges ?? 0) + unlinked.length,
      });
    }
  }

  const annotatedManual = manual.map((entry) => {
    const superseded = supersededBy.get(entry);
    return superseded ? { ...entry, supersededDetection: superseded } : entry;
  });
  return [...annotatedManual, ...survivors];
}

export type SubscriptionGroups = {
  /** Active patterns treated as subscriptions; the totals come from these. */
  subscriptions: ReviewedRecurringExpense[];
  /**
   * Active patterns that repeat but are not subscriptions — detection's guess,
   * or the user's when they said so. Denying a suggestion moves it here rather
   * than hiding it: it is still a real recurring expense, just not a
   * subscription, and hiding it would lose that.
   */
  otherRecurring: ReviewedRecurringExpense[];
  /** Overdue relative to the latest spending date, so not counted as active. */
  past: ReviewedRecurringExpense[];
  monthlySubscriptionCost: number;
  /** Active suggestions detection called subscriptions that nobody has judged. */
  awaitingReview: number;
};

/** Sorts reviewed patterns into the page's sections and totals them. */
export function groupReviewedRecurringExpenses(
  items: ReviewedRecurringExpense[],
): SubscriptionGroups {
  const past = items.filter((item) => !item.active);
  const active = items.filter((item) => item.active);
  const subscriptions = active.filter((item) => item.likelySubscription);
  const otherRecurring = active.filter((item) => !item.likelySubscription);

  return {
    subscriptions,
    otherRecurring,
    past,
    monthlySubscriptionCost: subscriptions.reduce(
      (total, item) => total + item.monthlyCost,
      0,
    ),
    awaitingReview: subscriptions.filter((item) => item.status === "undecided")
      .length,
  };
}
