const DAY_MS = 86_400_000;

export type RecurringCadence =
  | "weekly"
  | "biweekly"
  | "monthly"
  | "quarterly"
  | "semiannual"
  | "annual";

export type RecurringDetectionInput = {
  id: number;
  date: string;
  description: string;
  category: string;
  bucket: string;
  amount: string | number;
};

export type RecurringExpenseCandidate = {
  identifier: string;
  displayName: string;
  sampleDescription: string;
  searchTerm: string;
  category: string;
  bucket: string;
  cadence: RecurringCadence;
  cadenceLabel: string;
  occurrences: number;
  firstDate: string;
  lastDate: string;
  typicalAmount: number;
  monthlyCost: number;
  annualCost: number;
  amountStability: "fixed" | "variable";
  /** How many distinct prices this expense has held; 1 means it never changed. */
  priceLevels: number;
  confidence: "high" | "medium";
  confidenceScore: number;
  likelySubscription: boolean;
  active: boolean;
  /**
   * The spending rows this pattern was built from. Carried so a hand-entered
   * subscription covering the same charges can suppress it instead of the two
   * being counted separately.
   */
  transactionIds: number[];
};

type CadenceConfig = {
  key: RecurringCadence;
  label: string;
  days: number;
  tolerance: number;
  monthlyMultiplier: number;
};

const CADENCES: CadenceConfig[] = [
  {
    key: "weekly",
    label: "Weekly",
    days: 7,
    tolerance: 2,
    monthlyMultiplier: 52 / 12,
  },
  {
    key: "biweekly",
    label: "Every 2 weeks",
    days: 14,
    tolerance: 3,
    monthlyMultiplier: 26 / 12,
  },
  {
    key: "monthly",
    label: "Monthly",
    days: 30.44,
    tolerance: 6,
    monthlyMultiplier: 1,
  },
  {
    key: "quarterly",
    label: "Quarterly",
    days: 91.31,
    tolerance: 12,
    monthlyMultiplier: 1 / 3,
  },
  {
    key: "semiannual",
    label: "Every 6 months",
    days: 182.63,
    tolerance: 20,
    monthlyMultiplier: 1 / 6,
  },
  {
    key: "annual",
    label: "Annual",
    days: 365.25,
    tolerance: 35,
    monthlyMultiplier: 1 / 12,
  },
];

/** Cadence choices for the revise form, in the same order detection scores them. */
export function cadenceOptions(): { key: RecurringCadence; label: string }[] {
  return CADENCES.map(({ key, label }) => ({ key, label }));
}

export function cadenceLabelFor(cadence: RecurringCadence) {
  return CADENCES.find((item) => item.key === cadence)?.label ?? cadence;
}

/**
 * Normalizes a per-charge amount to monthly cost. Shared so a hand-corrected
 * amount or cadence produces exactly the figure detection would have.
 */
export function monthlyCostFor(amount: number, cadence: RecurringCadence) {
  const config = CADENCES.find((item) => item.key === cadence);
  return config ? amount * config.monthlyMultiplier : amount;
}

const DESCRIPTION_NOISE = new Set([
  "ach",
  "card",
  "checkcard",
  "debit",
  "online",
  "payment",
  "pmt",
  "pos",
  "purchase",
  "recurring",
  "transaction",
  "txn",
  "visa",
  "web",
  "www",
]);

const MONTH_TOKENS = new Set([
  "jan",
  "january",
  "feb",
  "february",
  "mar",
  "march",
  "apr",
  "april",
  "may",
  "jun",
  "june",
  "jul",
  "july",
  "aug",
  "august",
  "sep",
  "sept",
  "september",
  "oct",
  "october",
  "nov",
  "november",
  "dec",
  "december",
]);

const SUBSCRIPTION_WORDS =
  /\b(subscription|membership|streaming|netflix|spotify|hulu|disney|youtube|patreon|adobe|microsoft|icloud|dropbox|prime|audible|gym)\b/i;
const NON_SUBSCRIPTION_WORDS =
  /\b(rent|mortgage|utility|utilities|electric|water|gas|insurance|loan|debt|tax|childcare|tuition)\b/i;

function dayNumber(value: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }
  const result = date.getTime() / DAY_MS;
  return Number.isFinite(result) ? result : null;
}

function median(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[middle - 1] + sorted[middle]) / 2
    : sorted[middle];
}

function amountTolerance(reference: number) {
  return Math.max(1, reference * 0.08);
}

// A subscription's price is revised now and then rather than landing somewhere
// new every period, so an amount outside the tolerance of the price it is being
// compared against opens a new price level. Expects date order.
const MAX_PRICE_LEVELS = 4;
const MIN_CHARGES_PER_LEVEL = 3;
const MIN_CURRENT_LEVEL_CHARGES = 2;

function splitPriceLevels(amounts: number[]) {
  const raw: number[][] = [];
  let current: number[] = [];
  for (const amount of amounts) {
    if (current.length === 0) {
      current.push(amount);
      continue;
    }
    const reference = median(current);
    if (Math.abs(amount - reference) <= amountTolerance(reference)) {
      current.push(amount);
    } else {
      raw.push(current);
      current = [amount];
    }
  }
  if (current.length > 0) raw.push(current);
  if (raw.length < 3) return raw;

  // A price level is a price that *held*. One odd charge the series then returns
  // from — a duplicate, the end of a promotion, a one-off top-up — is an outlier
  // within the surrounding price, not a revision of it.
  const levels: number[][] = [];
  for (let index = 0; index < raw.length; index += 1) {
    const level = raw[index];
    const previous = levels[levels.length - 1];
    const next = raw[index + 1];
    if (level.length === 1 && previous && next) {
      const previousPrice = median(previous);
      if (
        Math.abs(median(next) - previousPrice) <=
        amountTolerance(previousPrice)
      ) {
        previous.push(...level, ...next);
        index += 1;
        continue;
      }
    }
    levels.push([...level]);
  }
  return levels;
}

function mode(values: string[]) {
  const counts = new Map<string, number>();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  return [...counts.entries()].sort(
    (a, b) => b[1] - a[1] || a[0].localeCompare(b[0]),
  )[0]?.[0] ?? "";
}

function titleCase(value: string) {
  return value.replace(/\b\w/g, (letter) => letter.toUpperCase());
}

/** Removes changing reference/date tokens while retaining merchant words. */
export function recurringDescriptionIdentifier(description: string) {
  const normalized = description
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
  const sourceTokens = normalized.split(/\s+/).filter(Boolean);
  const stableTokens = sourceTokens.filter(
    (token) =>
      token.length > 1 &&
      !DESCRIPTION_NOISE.has(token) &&
      !MONTH_TOKENS.has(token) &&
      !/^\d+$/.test(token) &&
      !/\d{3,}/.test(token),
  );
  const tokens = stableTokens.length > 0 ? stableTokens : sourceTokens;
  return tokens.slice(0, 6).join(" ");
}

function cadenceMatch(intervals: number[]) {
  let best:
    | { cadence: CadenceConfig; score: number; matchedIntervals: number }
    | undefined;

  for (const cadence of CADENCES) {
    let score = 0;
    let matchedIntervals = 0;
    for (const interval of intervals) {
      const multiple = Math.max(
        1,
        Math.min(3, Math.round(interval / cadence.days)),
      );
      const difference = Math.abs(interval - cadence.days * multiple);
      const allowedDifference = cadence.tolerance * multiple;
      if (difference > allowedDifference) continue;
      matchedIntervals += 1;
      const closeness = 1 - difference / allowedDifference;
      score += (multiple === 1 ? 1 : 0.62) * (0.75 + closeness * 0.25);
    }
    const averageScore = score / intervals.length;
    if (
      !best ||
      averageScore > best.score ||
      (averageScore === best.score && cadence.days > best.cadence.days)
    ) {
      best = { cadence, score: averageScore, matchedIntervals };
    }
  }

  if (!best) return null;
  const requiredMatches = Math.max(2, Math.ceil(intervals.length * 0.6));
  return best.matchedIntervals >= requiredMatches && best.score >= 0.62
    ? best
    : null;
}

function detectGroup(
  identifier: string,
  rows: RecurringDetectionInput[],
  latestDataDay: number,
): RecurringExpenseCandidate | null {
  const byDate = new Map<
    string,
    { amount: number; rows: RecurringDetectionInput[] }
  >();
  for (const row of rows) {
    const amount = Number(row.amount);
    if (!Number.isFinite(amount) || amount <= 0 || dayNumber(row.date) === null) {
      continue;
    }
    const item = byDate.get(row.date) ?? { amount: 0, rows: [] };
    item.amount += amount;
    item.rows.push(row);
    byDate.set(row.date, item);
  }
  const occurrences = [...byDate.entries()].sort(([a], [b]) =>
    a.localeCompare(b),
  );
  if (occurrences.length < 3) return null;

  const occurrenceDays = occurrences.map(([date]) => dayNumber(date)!);
  const intervals = occurrenceDays.slice(1).map((day, index) => {
    return day - occurrenceDays[index];
  });
  const cadenceResult = cadenceMatch(intervals);
  if (!cadenceResult) return null;

  const amounts = occurrences.map(([, item]) => item.amount);
  const medianAmount = median(amounts);
  const meanAmount =
    amounts.reduce((sum, amount) => sum + amount, 0) / amounts.length;
  const stableTolerance = amountTolerance(medianAmount);
  const stableRatio =
    amounts.filter((amount) => Math.abs(amount - medianAmount) <= stableTolerance)
      .length / amounts.length;
  const variance =
    amounts.reduce((sum, amount) => sum + (amount - meanAmount) ** 2, 0) /
    amounts.length;
  const coefficientOfVariation =
    meanAmount === 0 ? 0 : Math.sqrt(variance) / meanAmount;
  // Two shapes count as a fixed price: one that never moved, and one revised a
  // few times with each price holding for a stretch. Without the second, a
  // subscription that has had price rises over the years fails both the fixed
  // test (too much spread) and the variable test (spread is not random either),
  // and disappears from the page entirely.
  const levels = splitPriceLevels(amounts);
  const currentLevel = levels[levels.length - 1];
  const steadyPrice = stableRatio >= 0.67 && coefficientOfVariation <= 0.15;
  const revisedPrice =
    levels.length > 1 &&
    levels.length <= MAX_PRICE_LEVELS &&
    occurrences.length / levels.length >= MIN_CHARGES_PER_LEVEL &&
    currentLevel.length >= MIN_CURRENT_LEVEL_CHARGES;
  const fixedAmount = steadyPrice || revisedPrice;
  if (
    !fixedAmount &&
    (occurrences.length < 4 || coefficientOfVariation > 0.35)
  ) {
    return null;
  }

  const allRows = occurrences.flatMap(([, item]) => item.rows);
  const latestRow = allRows.reduce((latest, row) =>
    row.date > latest.date || (row.date === latest.date && row.id > latest.id)
      ? row
      : latest,
  );
  const cadence = cadenceResult.cadence;
  // Only a price that actually moved projects from its current level, so a
  // subscription that rose to $13.51 is not costed at the $5.99 it charged two
  // years ago. Anything already read as one steady price keeps its old median.
  const typicalAmount = !fixedAmount
    ? meanAmount
    : revisedPrice && !steadyPrice
      ? median(currentLevel)
      : medianAmount;
  const monthlyCost = typicalAmount * cadence.monthlyMultiplier;
  const descriptor = `${identifier} ${mode(allRows.map((row) => row.category))}`;
  const excludedFromSubscription = NON_SUBSCRIPTION_WORDS.test(descriptor);
  const likelySubscription =
    fixedAmount &&
    ["monthly", "quarterly", "annual"].includes(cadence.key) &&
    !excludedFromSubscription &&
    (SUBSCRIPTION_WORDS.test(descriptor) || typicalAmount <= 250);
  const daysSinceLast = latestDataDay - occurrenceDays.at(-1)!;
  const active = daysSinceLast <= cadence.days * 1.75 + cadence.tolerance;
  // Each extra price level is one more thing that could have been read wrong.
  const amountConfidence = !fixedAmount
    ? 1 - coefficientOfVariation
    : steadyPrice
      ? stableRatio
      : Math.max(0, 1 - (levels.length - 1) * 0.1);
  const confidenceScore = Math.min(
    1,
    cadenceResult.score * 0.7 + amountConfidence * 0.3,
  );

  return {
    identifier,
    displayName: titleCase(identifier),
    sampleDescription: latestRow.description,
    searchTerm: identifier.split(" ")[0],
    category: mode(allRows.map((row) => row.category)),
    bucket: mode(allRows.map((row) => row.bucket)),
    transactionIds: allRows.map((row) => row.id),
    cadence: cadence.key,
    cadenceLabel: cadence.label,
    occurrences: occurrences.length,
    firstDate: occurrences[0][0],
    lastDate: occurrences.at(-1)![0],
    typicalAmount,
    monthlyCost,
    annualCost: monthlyCost * 12,
    amountStability: fixedAmount ? "fixed" : "variable",
    priceLevels: levels.length,
    confidence: confidenceScore >= 0.8 ? "high" : "medium",
    confidenceScore,
    likelySubscription,
    active,
  };
}

export function detectRecurringExpenses(rows: RecurringDetectionInput[]) {
  const validRows = rows.filter((row) => dayNumber(row.date) !== null);
  const latestDataDay = Math.max(
    0,
    ...validRows.map((row) => dayNumber(row.date) ?? 0),
  );
  const groups = new Map<string, RecurringDetectionInput[]>();
  for (const row of validRows) {
    const identifier = recurringDescriptionIdentifier(row.description);
    if (identifier.length < 2) continue;
    const group = groups.get(identifier) ?? [];
    group.push(row);
    groups.set(identifier, group);
  }

  return [...groups.entries()]
    .map(([identifier, group]) => detectGroup(identifier, group, latestDataDay))
    .filter((item): item is RecurringExpenseCandidate => item !== null)
    .sort(
      (a, b) =>
        Number(b.active) - Number(a.active) ||
        Number(b.likelySubscription) - Number(a.likelySubscription) ||
        b.annualCost - a.annualCost ||
        a.displayName.localeCompare(b.displayName),
    );
}
