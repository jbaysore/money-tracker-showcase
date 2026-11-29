import { describe, expect, it } from "vitest";
import type {
  RecurringCadence,
  RecurringExpenseCandidate,
} from "@/lib/recurring-detection";
import { FREQUENCIES } from "@/lib/template-schedule";
import {
  CADENCE_TO_FREQUENCY,
  applySubscriptionDecisions,
  groupReviewedRecurringExpenses,
  manualSubscriptionToReviewed,
  mergeManualOverDetected,
  type ManualSubscriptionRecord,
  type SubscriptionDecisionInput,
} from "@/lib/subscription-decisions";

function candidate(
  overrides: Partial<RecurringExpenseCandidate> = {},
): RecurringExpenseCandidate {
  return {
    identifier: "spotify premium",
    displayName: "Spotify Premium",
    sampleDescription: "Spotify Premium",
    searchTerm: "spotify",
    category: "Entertainment",
    bucket: "Non-Essential",
    cadence: "monthly",
    cadenceLabel: "Monthly",
    occurrences: 6,
    firstDate: "2026-02-15",
    lastDate: "2026-07-15",
    typicalAmount: 13.51,
    monthlyCost: 13.51,
    annualCost: 162.12,
    amountStability: "fixed",
    priceLevels: 1,
    confidence: "high",
    confidenceScore: 0.9,
    likelySubscription: true,
    active: true,
    transactionIds: [],
    ...overrides,
  };
}

function decision(
  overrides: Partial<SubscriptionDecisionInput> = {},
): SubscriptionDecisionInput {
  return {
    identifier: "spotify premium",
    status: "confirmed",
    displayName: null,
    cadence: null,
    typicalAmount: null,
    notes: "",
    ...overrides,
  };
}

describe("applySubscriptionDecisions", () => {
  it("leaves an unjudged pattern exactly as detected", () => {
    const [result] = applySubscriptionDecisions([candidate()], []);
    expect(result.status).toBe("undecided");
    expect(result.likelySubscription).toBe(true);
    expect(result.revised).toEqual({
      displayName: false,
      cadence: false,
      typicalAmount: false,
    });
  });

  it("promotes a confirmed pattern detection did not call a subscription", () => {
    const [result] = applySubscriptionDecisions(
      [candidate({ likelySubscription: false })],
      [decision({ status: "confirmed" })],
    );
    expect(result.likelySubscription).toBe(true);
    expect(result.status).toBe("confirmed");
  });

  it("demotes a denied pattern detection did call a subscription", () => {
    const [result] = applySubscriptionDecisions(
      [candidate({ likelySubscription: true })],
      [decision({ status: "dismissed" })],
    );
    expect(result.likelySubscription).toBe(false);
    expect(result.status).toBe("dismissed");
  });

  it("recomputes cost from a corrected charge", () => {
    const [result] = applySubscriptionDecisions(
      [candidate()],
      [decision({ typicalAmount: 20 })],
    );
    expect(result.typicalAmount).toBe(20);
    expect(result.monthlyCost).toBeCloseTo(20, 10);
    expect(result.annualCost).toBeCloseTo(240, 10);
    expect(result.revised.typicalAmount).toBe(true);
  });

  it("recomputes cost and label from a corrected cadence", () => {
    const [result] = applySubscriptionDecisions(
      [candidate()],
      [decision({ cadence: "annual", typicalAmount: 120 })],
    );
    expect(result.cadenceLabel).toBe("Annual");
    expect(result.monthlyCost).toBeCloseTo(10, 10);
    expect(result.annualCost).toBeCloseTo(120, 10);
    expect(result.revised.cadence).toBe(true);
  });

  it("renames without touching the evidence detection derived", () => {
    const [result] = applySubscriptionDecisions(
      [candidate()],
      [decision({ displayName: "Spotify (family plan)" })],
    );
    expect(result.displayName).toBe("Spotify (family plan)");
    expect(result.revised.displayName).toBe(true);
    expect(result.occurrences).toBe(6);
    expect(result.firstDate).toBe("2026-02-15");
    expect(result.lastDate).toBe("2026-07-15");
    expect(result.active).toBe(true);
  });

  it("treats a blank or whitespace name as no override", () => {
    const [result] = applySubscriptionDecisions(
      [candidate()],
      [decision({ displayName: "   " })],
    );
    expect(result.displayName).toBe("Spotify Premium");
    expect(result.revised.displayName).toBe(false);
  });

  it("ignores a decision whose pattern no longer exists", () => {
    const results = applySubscriptionDecisions(
      [candidate()],
      [decision({ identifier: "renamed away", status: "dismissed" })],
    );
    expect(results).toHaveLength(1);
    expect(results[0].status).toBe("undecided");
  });
});

function manual(
  overrides: Partial<ManualSubscriptionRecord> = {},
): ManualSubscriptionRecord {
  return {
    id: 1,
    name: "Gym membership",
    cadence: "monthly",
    startDate: "2026-01-10",
    endDate: null,
    active: true,
    typicalAmount: null,
    notes: "",
    charges: [
      {
        id: 11,
        date: "2026-03-10",
        description: "Gym",
        category: "Health",
        bucket: "Essential",
        amount: 30,
      },
      {
        id: 12,
        date: "2026-01-10",
        description: "Gym",
        category: "Health",
        bucket: "Essential",
        amount: 30,
      },
      {
        id: 13,
        date: "2026-02-10",
        description: "Gym",
        category: "Health",
        bucket: "Essential",
        amount: 30,
      },
    ],
    ...overrides,
  };
}

describe("manualSubscriptionToReviewed", () => {
  it("derives the evidence from the linked charges, whatever order they arrive in", () => {
    const result = manualSubscriptionToReviewed(manual());
    expect(result.occurrences).toBe(3);
    expect(result.lastDate).toBe("2026-03-10");
    expect(result.category).toBe("Health");
    expect(result.linkedCharges?.map((charge) => charge.date)).toEqual([
      "2026-01-10",
      "2026-02-10",
      "2026-03-10",
    ]);
  });

  it("prefers the declared start date over the earliest charge", () => {
    const result = manualSubscriptionToReviewed(
      manual({ startDate: "2025-11-01" }),
    );
    expect(result.firstDate).toBe("2025-11-01");
  });

  it("falls back to the earliest charge when no start date was given", () => {
    const result = manualSubscriptionToReviewed(manual({ startDate: null }));
    expect(result.firstDate).toBe("2026-01-10");
  });

  it("takes the typical charge from the median of the links", () => {
    const result = manualSubscriptionToReviewed(
      manual({
        charges: [
          { id: 1, date: "2026-01-01", description: "a", category: "Health", bucket: "Essential", amount: 10 },
          { id: 2, date: "2026-02-01", description: "a", category: "Health", bucket: "Essential", amount: 30 },
          { id: 3, date: "2026-03-01", description: "a", category: "Health", bucket: "Essential", amount: 20 },
        ],
      }),
    );
    expect(result.typicalAmount).toBe(20);
    expect(result.amountStability).toBe("variable");
  });

  it("honours a stated charge over the linked amounts", () => {
    const result = manualSubscriptionToReviewed(
      manual({ typicalAmount: 45, cadence: "annual" }),
    );
    expect(result.typicalAmount).toBe(45);
    expect(result.monthlyCost).toBeCloseTo(3.75, 10);
    expect(result.annualCost).toBeCloseTo(45, 10);
    expect(result.revised.typicalAmount).toBe(true);
  });

  it("counts as a subscription without needing a verdict", () => {
    const result = manualSubscriptionToReviewed(manual());
    expect(result.likelySubscription).toBe(true);
    expect(result.status).toBe("confirmed");
    expect(result.source).toBe("manual");
  });

  it("keeps an ended subscription out of the active set", () => {
    const result = manualSubscriptionToReviewed(
      manual({ active: false, endDate: "2026-03-31" }),
    );
    expect(result.active).toBe(false);
    expect(result.endDate).toBe("2026-03-31");
  });

  it("survives having no linked charges left after a transaction delete", () => {
    const result = manualSubscriptionToReviewed(manual({ charges: [] }));
    expect(result.occurrences).toBe(0);
    expect(result.typicalAmount).toBe(0);
    expect(result.monthlyCost).toBe(0);
    expect(result.firstDate).toBe("2026-01-10");
    expect(result.lastDate).toBe("");
  });

  it("cannot collide with a detected identifier", () => {
    expect(manualSubscriptionToReviewed(manual({ id: 7 })).identifier).toBe(
      "manual:7",
    );
  });
});

describe("CADENCE_TO_FREQUENCY", () => {
  it("maps every detection cadence onto a real template schedule", () => {
    const cadences: RecurringCadence[] = [
      "weekly",
      "biweekly",
      "monthly",
      "quarterly",
      "semiannual",
      "annual",
    ];
    for (const cadence of cadences) {
      const frequency = CADENCE_TO_FREQUENCY[cadence];
      expect(FREQUENCIES).toContain(frequency);
      expect(frequency).not.toBe("none");
    }
  });

  it("renames only where the two vocabularies differ", () => {
    expect(CADENCE_TO_FREQUENCY.annual).toBe("yearly");
    expect(CADENCE_TO_FREQUENCY.monthly).toBe("monthly");
  });
});

describe("mergeManualOverDetected", () => {
  // The case that motivates manual entry: a subscription just under the
  // three-charge threshold that later crosses it. Before merging, the page
  // showed both cards and counted the cost twice.
  it("drops a detected pattern once a manual entry claims its charges", () => {
    const manualEntry = manualSubscriptionToReviewed(manual());
    const detected = applySubscriptionDecisions(
      [
        candidate({
          identifier: "gym",
          transactionIds: [11, 12, 13],
          monthlyCost: 30,
        }),
      ],
      [],
    );
    const merged = mergeManualOverDetected([manualEntry], detected);
    expect(merged).toHaveLength(1);
    expect(merged[0].source).toBe("manual");
    expect(groupReviewedRecurringExpenses(merged).monthlySubscriptionCost).toBeCloseTo(
      30,
      10,
    );
  });

  it("keeps a detected pattern that shares no charges", () => {
    const manualEntry = manualSubscriptionToReviewed(manual());
    const detected = applySubscriptionDecisions(
      [candidate({ identifier: "other", transactionIds: [90, 91, 92] })],
      [],
    );
    const merged = mergeManualOverDetected([manualEntry], detected);
    expect(merged).toHaveLength(2);
    expect(merged.some((item) => item.supersededDetection)).toBe(false);
  });

  it("supersedes on partial overlap, and says how many charges were missed", () => {
    // The user linked 3 charges; detection saw those plus two more.
    const manualEntry = manualSubscriptionToReviewed(manual());
    const detected = applySubscriptionDecisions(
      [
        candidate({
          identifier: "gym",
          transactionIds: [11, 12, 13, 14, 15],
          occurrences: 5,
        }),
      ],
      [],
    );
    const merged = mergeManualOverDetected([manualEntry], detected);
    expect(merged).toHaveLength(1);
    expect(merged[0].supersededDetection).toEqual({
      occurrences: 5,
      unlinkedCharges: 2,
    });
  });

  it("leaves detection alone when nothing has been entered by hand", () => {
    const detected = applySubscriptionDecisions(
      [candidate({ identifier: "a", transactionIds: [1, 2, 3] })],
      [],
    );
    expect(mergeManualOverDetected([], detected)).toEqual(detected);
  });

  it("supersedes a denied pattern too, so it cannot reappear as other recurring", () => {
    const manualEntry = manualSubscriptionToReviewed(manual());
    const detected = applySubscriptionDecisions(
      [candidate({ identifier: "gym", transactionIds: [11, 12, 13] })],
      [decision({ identifier: "gym", status: "dismissed" })],
    );
    const groups = groupReviewedRecurringExpenses(
      mergeManualOverDetected([manualEntry], detected),
    );
    expect(groups.otherRecurring).toHaveLength(0);
    expect(groups.subscriptions).toHaveLength(1);
  });

  it("attributes one detected pattern to each manual entry that claims part of it", () => {
    const first = manualSubscriptionToReviewed(manual({ id: 1 }));
    const second = manualSubscriptionToReviewed(
      manual({
        id: 2,
        charges: [
          {
            id: 14,
            date: "2026-04-10",
            description: "Gym",
            category: "Health",
            bucket: "Essential",
            amount: 30,
          },
        ],
      }),
    );
    const detected = applySubscriptionDecisions(
      [candidate({ identifier: "gym", transactionIds: [11, 14], occurrences: 4 })],
      [],
    );
    const merged = mergeManualOverDetected([first, second], detected);
    expect(merged.filter((item) => item.source === "detected")).toHaveLength(0);
    expect(merged.filter((item) => item.supersededDetection)).toHaveLength(2);
  });
});

describe("groupReviewedRecurringExpenses", () => {
  it("totals manual and detected subscriptions together", () => {
    const detected = applySubscriptionDecisions(
      [candidate({ identifier: "a", typicalAmount: 10, monthlyCost: 10 })],
      [],
    );
    const groups = groupReviewedRecurringExpenses([
      manualSubscriptionToReviewed(manual()),
      ...detected,
    ]);
    expect(groups.subscriptions).toHaveLength(2);
    expect(groups.monthlySubscriptionCost).toBeCloseTo(40, 10);
  });

  it("does not count a manual entry as awaiting review", () => {
    const groups = groupReviewedRecurringExpenses([
      manualSubscriptionToReviewed(manual()),
    ]);
    expect(groups.awaitingReview).toBe(0);
  });

  it("files an ended manual subscription under past", () => {
    const groups = groupReviewedRecurringExpenses([
      manualSubscriptionToReviewed(manual({ active: false })),
    ]);
    expect(groups.subscriptions).toHaveLength(0);
    expect(groups.past).toHaveLength(1);
    expect(groups.monthlySubscriptionCost).toBe(0);
  });
});

describe("groupReviewedRecurringExpenses (detected)", () => {
  it("counts only active subscriptions toward the totals", () => {
    const items = applySubscriptionDecisions(
      [
        candidate({ identifier: "a", typicalAmount: 10, monthlyCost: 10 }),
        candidate({
          identifier: "b",
          typicalAmount: 5,
          monthlyCost: 5,
          active: false,
        }),
        candidate({
          identifier: "c",
          typicalAmount: 7,
          monthlyCost: 7,
          likelySubscription: false,
        }),
      ],
      [],
    );
    const groups = groupReviewedRecurringExpenses(items);
    expect(groups.subscriptions.map((item) => item.identifier)).toEqual(["a"]);
    expect(groups.otherRecurring.map((item) => item.identifier)).toEqual(["c"]);
    expect(groups.past.map((item) => item.identifier)).toEqual(["b"]);
    expect(groups.monthlySubscriptionCost).toBeCloseTo(10, 10);
  });

  it("moves a denied suggestion to other recurring rather than hiding it", () => {
    const items = applySubscriptionDecisions(
      [candidate({ identifier: "a" })],
      [decision({ identifier: "a", status: "dismissed" })],
    );
    const groups = groupReviewedRecurringExpenses(items);
    expect(groups.subscriptions).toHaveLength(0);
    expect(groups.otherRecurring.map((item) => item.identifier)).toEqual(["a"]);
    expect(groups.monthlySubscriptionCost).toBe(0);
  });

  it("counts only unjudged suggestions as awaiting review", () => {
    const items = applySubscriptionDecisions(
      [candidate({ identifier: "a" }), candidate({ identifier: "b" })],
      [decision({ identifier: "a", status: "confirmed" })],
    );
    expect(groupReviewedRecurringExpenses(items).awaitingReview).toBe(1);
  });

  it("includes a confirmed pattern in the total at its corrected cost", () => {
    const items = applySubscriptionDecisions(
      [candidate({ identifier: "a", likelySubscription: false })],
      [
        decision({
          identifier: "a",
          status: "confirmed",
          cadence: "annual",
          typicalAmount: 120,
        }),
      ],
    );
    const groups = groupReviewedRecurringExpenses(items);
    expect(groups.subscriptions).toHaveLength(1);
    expect(groups.monthlySubscriptionCost).toBeCloseTo(10, 10);
  });
});
