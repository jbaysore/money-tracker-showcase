import { and, eq, gte, lte, sql } from "drizzle-orm";
import { getDb } from "@/lib/db";
import {
  contexts,
  reimbursementAllocations,
  transactionContexts,
  transactions,
} from "@/lib/db/schema";
import type { TransactionFilters } from "@/lib/transactions";
import {
  exclusionNotInClause,
  listExcludedCategories,
} from "@/lib/exclusions";

export type AnalysisFilters = TransactionFilters & {
  /** When true (default for Dashboard/Analysis), omit excluded categories. */
  excludeFromTotals?: boolean;
  /** When false (default), remove linked reimbursement portions from totals. */
  cashFlow?: boolean;
};

function buildWhere(filters: AnalysisFilters = {}) {
  const clauses = [];
  if (filters.from) clauses.push(gte(transactions.date, filters.from));
  if (filters.to) clauses.push(lte(transactions.date, filters.to));
  if (filters.category) clauses.push(eq(transactions.category, filters.category));
  if (filters.bucket) clauses.push(eq(transactions.bucket, filters.bucket));
  if (filters.entryType) {
    clauses.push(eq(transactions.entryType, filters.entryType));
  }
  if (filters.contextId) {
    clauses.push(
      sql`exists (select 1 from ${transactionContexts} where ${transactionContexts.transactionId} = ${transactions.id} and ${transactionContexts.contextId} = ${filters.contextId})`,
    );
  }
  if (filters.excludeFromTotals !== false) {
    const excl = exclusionNotInClause();
    if (excl) clauses.push(excl);
  }
  return clauses.length ? and(...clauses) : undefined;
}

export type SummaryRow = {
  key: string;
  income: number;
  spending: number;
};

function toSummary(
  rows: { key: string; entryType: string; total: string | number | null }[],
): SummaryRow[] {
  const map = new Map<string, SummaryRow>();
  for (const row of rows) {
    const current = map.get(row.key) ?? { key: row.key, income: 0, spending: 0 };
    const total = Number(row.total ?? 0);
    if (row.entryType === "income") current.income += total;
    if (row.entryType === "spending") current.spending += total;
    map.set(row.key, current);
  }
  return [...map.values()].sort((a, b) => a.key.localeCompare(b.key));
}

function effectiveAmount(cashFlow = false) {
  return cashFlow
    ? sql<number>`cast(${transactions.amount} as real)`
    : sql<number>`max(cast(${transactions.amount} as real) - coalesce(cast(${reimbursementAllocations.amount} as real), 0), 0)`;
}

export function summarizeByMonth(filters: AnalysisFilters = {}) {
  const db = getDb();
  const where = buildWhere(filters);
  const amount = effectiveAmount(filters.cashFlow);
  const rows = db
    .select({
      key: sql<string>`substr(${transactions.date}, 1, 7)`,
      entryType: transactions.entryType,
      total: sql<number>`sum(${amount})`,
    })
    .from(transactions)
    .leftJoin(
      reimbursementAllocations,
      eq(reimbursementAllocations.transactionId, transactions.id),
    )
    .where(where)
    .groupBy(sql`substr(${transactions.date}, 1, 7)`, transactions.entryType)
    .all();
  return toSummary(rows);
}

export function summarizeByCategory(filters: AnalysisFilters = {}) {
  const db = getDb();
  const where = buildWhere(filters);
  const amount = effectiveAmount(filters.cashFlow);
  const rows = db
    .select({
      key: transactions.category,
      entryType: transactions.entryType,
      total: sql<number>`sum(${amount})`,
    })
    .from(transactions)
    .leftJoin(
      reimbursementAllocations,
      eq(reimbursementAllocations.transactionId, transactions.id),
    )
    .where(where)
    .groupBy(transactions.category, transactions.entryType)
    .all();
  return toSummary(rows);
}

export function summarizeByBucket(filters: AnalysisFilters = {}) {
  const db = getDb();
  const where = buildWhere(filters);
  const amount = effectiveAmount(filters.cashFlow);
  const rows = db
    .select({
      key: transactions.bucket,
      entryType: transactions.entryType,
      total: sql<number>`sum(${amount})`,
    })
    .from(transactions)
    .leftJoin(
      reimbursementAllocations,
      eq(reimbursementAllocations.transactionId, transactions.id),
    )
    .where(where)
    .groupBy(transactions.bucket, transactions.entryType)
    .all();
  return toSummary(rows);
}

export type MonthlyBucketSpendingRow = {
  key: string;
  bucket: string;
  spending: number;
};

/** Spending grouped by both month and bucket for 100%-of-spend mix trends. */
export function summarizeSpendingByMonthAndBucket(
  filters: AnalysisFilters = {},
): MonthlyBucketSpendingRow[] {
  const db = getDb();
  const where = buildWhere({ ...filters, entryType: "spending" });
  const amount = effectiveAmount(filters.cashFlow);
  return db
    .select({
      key: sql<string>`substr(${transactions.date}, 1, 7)`,
      bucket: transactions.bucket,
      spending: sql<number>`sum(${amount})`,
    })
    .from(transactions)
    .leftJoin(
      reimbursementAllocations,
      eq(reimbursementAllocations.transactionId, transactions.id),
    )
    .where(where)
    .groupBy(sql`substr(${transactions.date}, 1, 7)`, transactions.bucket)
    .all()
    .map((row) => ({ ...row, spending: Number(row.spending ?? 0) }));
}

/** Each multi-context transaction contributes its full effective amount to each tag. */
export function summarizeByContext(filters: AnalysisFilters = {}) {
  const db = getDb();
  const where = buildWhere(filters);
  const amount = effectiveAmount(filters.cashFlow);
  const rows = db
    .select({
      key: contexts.name,
      entryType: transactions.entryType,
      total: sql<number>`sum(${amount})`,
    })
    .from(transactions)
    .innerJoin(
      transactionContexts,
      eq(transactionContexts.transactionId, transactions.id),
    )
    .innerJoin(contexts, eq(contexts.id, transactionContexts.contextId))
    .leftJoin(
      reimbursementAllocations,
      eq(reimbursementAllocations.transactionId, transactions.id),
    )
    .where(where)
    .groupBy(contexts.name, transactions.entryType)
    .all();
  return toSummary(rows);
}

export function summarizePeriod(filters: AnalysisFilters = {}) {
  const byType = summarizeByBucket({ ...filters, bucket: undefined });
  // Aggregate all buckets into one period total
  let income = 0;
  let spending = 0;
  for (const row of byType) {
    income += row.income;
    spending += row.spending;
  }
  return { income, spending, net: income - spending };
}

export function topSpendingCategories(
  filters: AnalysisFilters = {},
  limit = 8,
) {
  return summarizeByCategory(filters)
    .filter((r) => r.spending > 0)
    .sort((a, b) => b.spending - a.spending)
    .slice(0, limit);
}

export function listDataYearRange(): { minYear: number; maxYear: number } {
  const db = getDb();
  const row = db
    .select({
      minDate: sql<string | null>`min(${transactions.date})`,
      maxDate: sql<string | null>`max(${transactions.date})`,
    })
    .from(transactions)
    .get();

  const now = new Date().getFullYear();
  if (!row?.minDate || !row?.maxDate) {
    return { minYear: now, maxYear: now };
  }
  return {
    minYear: Number(row.minDate.slice(0, 4)),
    maxYear: Number(row.maxDate.slice(0, 4)),
  };
}

export function getExclusionNote() {
  const excluded = listExcludedCategories();
  return excluded;
}
