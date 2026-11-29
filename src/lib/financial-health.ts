import { listTransactionReimbursements } from "@/lib/reimbursements";
import { listTransactions } from "@/lib/transactions";

export type SpendingAnomalyInput = {
  id: number;
  date: string;
  description: string;
  category: string;
  bucket: string;
  amount: number;
};

export type MonthlySpendingAnomaly = SpendingAnomalyInput & {
  typicalAmount: number;
  multipleOfTypical: number;
  excessAmount: number;
  historyCount: number;
};

function median(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[middle - 1] + sorted[middle]) / 2
    : sorted[middle];
}

/**
 * Flags material purchases that are at least 2.5x the same category's typical
 * charge. Three historical charges are required, and the purchase must account
 * for at least 3% of the selected month's spending to avoid tiny-value noise.
 */
export function findMonthlySpendingAnomalies(
  current: SpendingAnomalyInput[],
  history: SpendingAnomalyInput[],
  currentMonthSpending: number,
  limit = 3,
): MonthlySpendingAnomaly[] {
  if (currentMonthSpending <= 0) return [];
  const historyByCategory = new Map<string, number[]>();
  for (const row of history) {
    if (!Number.isFinite(row.amount) || row.amount <= 0) continue;
    const amounts = historyByCategory.get(row.category) ?? [];
    amounts.push(row.amount);
    historyByCategory.set(row.category, amounts);
  }

  return current
    .flatMap((row) => {
      const amounts = historyByCategory.get(row.category) ?? [];
      if (amounts.length < 3 || row.amount < currentMonthSpending * 0.03) {
        return [];
      }
      const typicalAmount = median(amounts);
      if (typicalAmount <= 0 || row.amount < typicalAmount * 2.5) return [];
      return [
        {
          ...row,
          typicalAmount,
          multipleOfTypical: row.amount / typicalAmount,
          excessAmount: row.amount - typicalAmount,
          historyCount: amounts.length,
        },
      ];
    })
    .sort(
      (a, b) =>
        b.excessAmount - a.excessAmount ||
        b.multipleOfTypical - a.multipleOfTypical ||
        b.date.localeCompare(a.date) ||
        b.id - a.id,
    )
    .slice(0, limit);
}

function shiftMonth(monthKey: string, delta: number) {
  const [year, month] = monthKey.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1 + delta, 1));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

function monthBounds(monthKey: string) {
  const [year, month] = monthKey.split("-").map(Number);
  return {
    from: `${monthKey}-01`,
    to: `${monthKey}-${String(new Date(Date.UTC(year, month, 0)).getUTCDate()).padStart(2, "0")}`,
  };
}

export function detectMonthlySpendingAnomalies({
  monthKey,
  currentMonthSpending,
  cashFlow = false,
  contextId,
  historyMonths = 6,
}: {
  monthKey: string;
  currentMonthSpending: number;
  cashFlow?: boolean;
  contextId?: number;
  historyMonths?: number;
}) {
  const normalizedHistoryMonths = Math.max(1, Math.floor(historyMonths));
  const currentRange = monthBounds(monthKey);
  const historyRange = {
    from: monthBounds(shiftMonth(monthKey, -normalizedHistoryMonths)).from,
    to: monthBounds(shiftMonth(monthKey, -1)).to,
  };
  const commonFilters = {
    entryType: "spending" as const,
    contextId,
    excludeFromTotals: true,
    cashFlow,
  };
  const currentRows = listTransactions({ ...commonFilters, ...currentRange });
  const historyRows = listTransactions({ ...commonFilters, ...historyRange });
  const allRows = [...currentRows, ...historyRows];
  const reimbursements = new Map(
    listTransactionReimbursements(allRows.map((row) => row.id)).map((item) => [
      item.transactionId,
      Number(item.amount),
    ]),
  );
  const toInput = (row: (typeof allRows)[number]): SpendingAnomalyInput => ({
    id: row.id,
    date: row.date,
    description: row.description,
    category: row.category,
    bucket: row.bucket,
    amount: cashFlow
      ? Number(row.amount)
      : Math.max(Number(row.amount) - (reimbursements.get(row.id) ?? 0), 0),
  });

  return findMonthlySpendingAnomalies(
    currentRows.map(toInput),
    historyRows.map(toInput),
    currentMonthSpending,
  );
}
