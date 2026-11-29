import type { SummaryRow } from "@/lib/analysis";

export type AmountComparison = {
  current: number;
  previous: number;
  change: number;
  percentChange: number | null;
};

export type SpendingComparisonRow = AmountComparison & {
  key: string;
};

export type SavingsRateComparison = {
  current: number | null;
  previous: number | null;
  change: number | null;
};

export type RollingTrendPoint = {
  key: string;
  income: number;
  spending: number;
  net: number;
  savingsRate: number | null;
};

export type SpendingChangeDrivers = {
  increases: SpendingComparisonRow[];
  decreases: SpendingComparisonRow[];
  increaseTotal: number;
  decreaseTotal: number;
  netChange: number;
};

export type BucketMixRole = "essential" | "discretionary" | "other";

export type BucketMixComparisonRow = {
  key: string;
  role: BucketMixRole;
  current: number;
  previous: number;
  currentShare: number;
  previousShare: number;
  shareChange: number;
};

export type BucketMixRoleSummary = {
  role: BucketMixRole;
  current: number;
  previous: number;
  currentShare: number;
  previousShare: number;
  shareChange: number;
};

export type BucketMixComparison = {
  rows: BucketMixComparisonRow[];
  roles: BucketMixRoleSummary[];
  currentTotal: number;
  previousTotal: number;
};

export type BucketMixTrendPoint = {
  key: string;
  total: number;
  buckets: {
    key: string;
    spending: number;
    share: number;
  }[];
};

function cleanZero(value: number) {
  return Math.abs(value) < 1e-9 ? 0 : value;
}

/**
 * Recognizes common bucket labels without hiding custom buckets. Unrecognized
 * names remain visible as "other" rather than being guessed into either side.
 */
export function bucketMixRole(name: string): BucketMixRole {
  const normalized = name
    .trim()
    .toLowerCase()
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ");
  if (/^(essential|needs?|necessities|necessary)$/.test(normalized)) {
    return "essential";
  }
  if (
    /^(non essential|nonessential|discretionary|wants?|waste)$/.test(
      normalized,
    )
  ) {
    return "discretionary";
  }
  return "other";
}

/** Compares bucket shares of total spending; share changes are percentage points. */
export function compareBucketMix(
  currentRows: SummaryRow[],
  previousRows: SummaryRow[],
): BucketMixComparison {
  const currentByKey = new Map(
    currentRows.map((row) => [row.key, cleanZero(row.spending)]),
  );
  const previousByKey = new Map(
    previousRows.map((row) => [row.key, cleanZero(row.spending)]),
  );
  const currentTotal = cleanZero(
    [...currentByKey.values()].reduce((total, value) => total + value, 0),
  );
  const previousTotal = cleanZero(
    [...previousByKey.values()].reduce((total, value) => total + value, 0),
  );
  const keys = new Set([...currentByKey.keys(), ...previousByKey.keys()]);
  const rows = [...keys]
    .map((key) => {
      const current = currentByKey.get(key) ?? 0;
      const previous = previousByKey.get(key) ?? 0;
      const currentShare = currentTotal > 0 ? current / currentTotal : 0;
      const previousShare = previousTotal > 0 ? previous / previousTotal : 0;
      return {
        key,
        role: bucketMixRole(key),
        current,
        previous,
        currentShare,
        previousShare,
        shareChange: cleanZero(currentShare - previousShare),
      };
    })
    .filter((row) => row.current !== 0 || row.previous !== 0)
    .sort(
      (a, b) =>
        b.currentShare - a.currentShare ||
        b.previousShare - a.previousShare ||
        a.key.localeCompare(b.key),
    );

  const roleOrder: BucketMixRole[] = [
    "essential",
    "discretionary",
    "other",
  ];
  const roles = roleOrder.map((role) => {
    const current = cleanZero(
      rows
        .filter((row) => row.role === role)
        .reduce((total, row) => total + row.current, 0),
    );
    const previous = cleanZero(
      rows
        .filter((row) => row.role === role)
        .reduce((total, row) => total + row.previous, 0),
    );
    const currentShare = currentTotal > 0 ? current / currentTotal : 0;
    const previousShare = previousTotal > 0 ? previous / previousTotal : 0;
    return {
      role,
      current,
      previous,
      currentShare,
      previousShare,
      shareChange: cleanZero(currentShare - previousShare),
    };
  });

  return { rows, roles, currentTotal, previousTotal };
}

/** Fills missing months and buckets so stacked mix bars share one legend. */
export function buildBucketMixTrend(
  rows: { key: string; bucket: string; spending: number }[],
  periodKeys: string[],
  bucketKeys: string[],
): BucketMixTrendPoint[] {
  const amountByMonthAndBucket = new Map<string, number>();
  for (const row of rows) {
    const mapKey = `${row.key}\u0000${row.bucket}`;
    amountByMonthAndBucket.set(
      mapKey,
      cleanZero((amountByMonthAndBucket.get(mapKey) ?? 0) + row.spending),
    );
  }

  return periodKeys.map((key) => {
    const amounts = bucketKeys.map((bucket) => ({
      key: bucket,
      spending: amountByMonthAndBucket.get(`${key}\u0000${bucket}`) ?? 0,
    }));
    const total = cleanZero(
      amounts.reduce((sum, item) => sum + item.spending, 0),
    );
    return {
      key,
      total,
      buckets: amounts.map((item) => ({
        ...item,
        share: total > 0 ? item.spending / total : 0,
      })),
    };
  });
}

/**
 * Percentage change uses the absolute prior value as its baseline. This keeps
 * net comparisons intuitive when the prior period was negative. A zero prior
 * value has no meaningful percentage and is represented by null.
 */
export function compareAmounts(
  currentValue: number,
  previousValue: number,
): AmountComparison {
  const current = cleanZero(currentValue);
  const previous = cleanZero(previousValue);
  const change = cleanZero(current - previous);
  const percentChange =
    previous === 0 ? null : cleanZero(change / Math.abs(previous));

  return { current, previous, change, percentChange };
}

/**
 * Joins both periods so newly used and no-longer-used buckets/categories stay
 * visible. Income-only rows are omitted because this comparison is explicitly
 * for spending.
 */
export function compareSpendingRows(
  currentRows: SummaryRow[],
  previousRows: SummaryRow[],
): SpendingComparisonRow[] {
  const currentByKey = new Map(
    currentRows.map((row) => [row.key, row.spending]),
  );
  const previousByKey = new Map(
    previousRows.map((row) => [row.key, row.spending]),
  );
  const keys = new Set([...currentByKey.keys(), ...previousByKey.keys()]);

  return [...keys]
    .map((key) => ({
      key,
      ...compareAmounts(currentByKey.get(key) ?? 0, previousByKey.get(key) ?? 0),
    }))
    .filter((row) => row.current !== 0 || row.previous !== 0)
    .sort(
      (a, b) =>
        Math.max(b.current, b.previous) - Math.max(a.current, a.previous) ||
        a.key.localeCompare(b.key),
    );
}

/** Ranks the categories that added to or reduced spending between periods. */
export function rankSpendingChangeDrivers(
  rows: SpendingComparisonRow[],
): SpendingChangeDrivers {
  const increases = rows
    .filter((row) => row.change > 0)
    .sort((a, b) => b.change - a.change || a.key.localeCompare(b.key));
  const decreases = rows
    .filter((row) => row.change < 0)
    .sort((a, b) => a.change - b.change || a.key.localeCompare(b.key));
  const increaseTotal = cleanZero(
    increases.reduce((total, row) => total + row.change, 0),
  );
  const decreaseTotal = cleanZero(
    decreases.reduce((total, row) => total + Math.abs(row.change), 0),
  );

  return {
    increases,
    decreases,
    increaseTotal,
    decreaseTotal,
    netChange: cleanZero(increaseTotal - decreaseTotal),
  };
}

/** Savings rate is unavailable when a period has no positive income. */
export function calculateSavingsRate(income: number, spending: number) {
  const normalizedIncome = cleanZero(income);
  if (normalizedIncome <= 0) return null;
  return cleanZero((normalizedIncome - cleanZero(spending)) / normalizedIncome);
}

/** Rate changes are expressed as percentage-point differences. */
export function compareSavingsRates(
  current: Pick<SummaryRow, "income" | "spending">,
  previous: Pick<SummaryRow, "income" | "spending">,
): SavingsRateComparison {
  const currentRate = calculateSavingsRate(current.income, current.spending);
  const previousRate = calculateSavingsRate(previous.income, previous.spending);
  return {
    current: currentRate,
    previous: previousRate,
    change:
      currentRate === null || previousRate === null
        ? null
        : cleanZero(currentRate - previousRate),
  };
}

/** Fills requested months so every rolling chart shares the same time axis. */
export function buildRollingTrend(
  rows: SummaryRow[],
  periodKeys: string[],
): RollingTrendPoint[] {
  const byKey = new Map(rows.map((row) => [row.key, row]));
  return periodKeys.map((key) => {
    const row = byKey.get(key);
    const income = row?.income ?? 0;
    const spending = row?.spending ?? 0;
    return {
      key,
      income,
      spending,
      net: cleanZero(income - spending),
      savingsRate: row ? calculateSavingsRate(income, spending) : null,
    };
  });
}
