import { randomUUID } from "node:crypto";
import { and, asc, desc, eq, gte, inArray, lte, ne, or, sql } from "drizzle-orm";
import type { SQLiteColumn } from "drizzle-orm/sqlite-core";
import { getDb } from "@/lib/db";
import {
  categoryDefinitions,
  contexts,
  personalDebtCases,
  personalDebtPayments,
  reimbursementAllocations,
  reimbursementCases,
  transactions,
  transactionContexts,
  type EntryType,
} from "@/lib/db/schema";
import {
  formatAmount,
  splitPartSchema,
  transactionFieldsSchema,
  transactionInputSchema,
  type SplitPartInput,
  type TransactionFields,
  type TransactionInput,
} from "@/lib/validation";
import { recordUndo } from "@/lib/undo";
import { ensureContextIdsByNames } from "@/lib/contexts";
import { exclusionNotInClause } from "@/lib/exclusions";

// The fields a bulk edit can change, captured before the change so the recycle
// bin can restore them.
function captureBulkBefore(ids: number[]) {
  return getDb()
    .select({
      id: transactions.id,
      category: transactions.category,
      bucket: transactions.bucket,
      reviewed: transactions.reviewed,
    })
    .from(transactions)
    .where(inArray(transactions.id, ids))
    .all();
}

function toCents(value: string | number) {
  return Math.round(Number(value) * 100);
}

export type TransactionFilters = {
  from?: string;
  to?: string;
  category?: string;
  bucket?: string;
  entryType?: EntryType;
  contextId?: number;
  /** Match the categories included in Dashboard/Analysis report totals. */
  excludeFromTotals?: boolean;
  /**
   * Within a report view, keep excluded categories in the results. Analysis's
   * raw totals count them, so their drill-downs must too.
   */
  includeExcludedCategories?: boolean;
  /** Include full transaction amounts instead of personal reimbursement adjustments. */
  cashFlow?: boolean;
  /** Free-text query matched across description, category, bucket, contexts, amount, date. */
  search?: string;
};

// Case-insensitive "contains" that treats the user's LIKE metacharacters as
// literals (so a "_" or "%" in the query doesn't act as a wildcard).
function likeContains(column: SQLiteColumn, term: string) {
  const escaped = term.replace(/[\\%_]/g, (ch) => `\\${ch}`);
  return sql`${column} like ${`%${escaped}%`} escape '\\'`;
}

function canonicalBucket(category: string, fallback: string) {
  const definition = getDb()
    .select({ bucket: categoryDefinitions.bucket })
    .from(categoryDefinitions)
    .where(eq(categoryDefinitions.name, category))
    .get();
  return definition?.bucket ?? fallback;
}

export function canonicalBucketMap() {
  return new Map(
    getDb()
      .select({
        category: categoryDefinitions.name,
        bucket: categoryDefinitions.bucket,
      })
      .from(categoryDefinitions)
      .all()
      .map((row) => [row.category, row.bucket]),
  );
}

function buildWhere(filters: TransactionFilters = {}) {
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
  if (filters.excludeFromTotals) {
    if (!filters.includeExcludedCategories) {
      const exclusion = exclusionNotInClause();
      if (exclusion) clauses.push(exclusion);
    }
    if (!filters.cashFlow) {
      clauses.push(
        sql`cast(${transactions.amount} as real) > coalesce((select cast(${reimbursementAllocations.amount} as real) from ${reimbursementAllocations} where ${reimbursementAllocations.transactionId} = ${transactions.id}), 0)`,
      );
    }
  }
  const search = filters.search?.trim();
  if (search) {
    const fields = [
      likeContains(transactions.description, search),
      likeContains(transactions.category, search),
      likeContains(transactions.bucket, search),
      likeContains(transactions.date, search),
    ];
    // Amounts are stored like "84.20"; ignore "$", commas, and spaces the user
    // may type so "$1,200" still matches "1200.00".
    const amountTerm = search.replace(/[$,\s]/g, "");
    if (amountTerm) {
      fields.push(likeContains(transactions.amount, amountTerm));
    }
    const contextSearch = likeContains(contexts.name, search);
    fields.push(
      sql`exists (select 1 from ${transactionContexts} inner join ${contexts} on ${contexts.id} = ${transactionContexts.contextId} where ${transactionContexts.transactionId} = ${transactions.id} and ${contextSearch})`,
    );
    clauses.push(or(...fields));
  }
  return clauses.length ? and(...clauses) : undefined;
}

export type TransactionSort = "date" | "amount" | "category" | "description";
export type SortDirection = "asc" | "desc";

export const TRANSACTIONS_PAGE_SIZE = 50;

export type TransactionQuery = TransactionFilters & {
  sort?: TransactionSort;
  dir?: SortDirection;
  /** 1-based page. Omit to return every matching row (e.g. CSV export). */
  page?: number;
  pageSize?: number;
};

function transactionAmount(filters: TransactionFilters = {}) {
  return filters.excludeFromTotals && !filters.cashFlow
    ? sql<number>`max(cast(${transactions.amount} as real) - coalesce((select cast(${reimbursementAllocations.amount} as real) from ${reimbursementAllocations} where ${reimbursementAllocations.transactionId} = ${transactions.id}), 0), 0)`
    : sql<number>`cast(${transactions.amount} as real)`;
}

// Amounts are stored as decimal strings, so numeric columns are cast before
// ordering; text/date columns sort lexically (ISO dates order correctly). Each
// sort has a stable id tiebreaker so pagination can't drop or repeat rows.
function buildOrderBy(
  sort: TransactionSort = "date",
  dir: SortDirection = "desc",
  filters: TransactionFilters = {},
) {
  const direction = dir === "asc" ? asc : desc;
  switch (sort) {
    case "amount":
      return [
        direction(transactionAmount(filters)),
        desc(transactions.id),
      ];
    case "category":
      return [
        direction(transactions.category),
        desc(transactions.date),
        desc(transactions.id),
      ];
    case "description":
      return [
        direction(transactions.description),
        desc(transactions.date),
        desc(transactions.id),
      ];
    case "date":
    default:
      return [direction(transactions.date), direction(transactions.id)];
  }
}

export function listTransactions(query: TransactionQuery = {}) {
  const db = getDb();
  const where = buildWhere(query);
  let statement = db
    .select()
    .from(transactions)
    .where(where)
    .orderBy(...buildOrderBy(query.sort, query.dir, query))
    .$dynamic();
  if (query.page != null) {
    const pageSize = query.pageSize ?? TRANSACTIONS_PAGE_SIZE;
    const page = Math.max(1, Math.floor(query.page));
    statement = statement.limit(pageSize).offset((page - 1) * pageSize);
  }
  return statement.all();
}

export function countTransactions(filters: TransactionFilters = {}) {
  const db = getDb();
  const row = db
    .select({ count: sql<number>`count(*)` })
    .from(transactions)
    .where(buildWhere(filters))
    .get();
  return Number(row?.count ?? 0);
}

export type TransactionAmountSummary = {
  income: number;
  spending: number;
  net: number;
};

/** Totals for the exact rows and report-adjusted amounts in a drill-down view. */
export function summarizeTransactions(
  filters: TransactionFilters = {},
): TransactionAmountSummary {
  const amount = transactionAmount(filters);
  const rows = getDb()
    .select({
      entryType: transactions.entryType,
      total: sql<number>`sum(${amount})`,
    })
    .from(transactions)
    .where(buildWhere(filters))
    .groupBy(transactions.entryType)
    .all();
  let income = 0;
  let spending = 0;
  for (const row of rows) {
    if (row.entryType === "income") income = Number(row.total ?? 0);
    if (row.entryType === "spending") spending = Number(row.total ?? 0);
  }
  return { income, spending, net: income - spending };
}

export function getTransaction(id: number) {
  const db = getDb();
  return db.select().from(transactions).where(eq(transactions.id, id)).get();
}

/**
 * Find an existing transaction identical to `input` on every stored field
 * (date, description, category, canonical bucket, type, amount) — the basis for
 * the "possible duplicate" warning on create. Compares against the values that
 * would actually be saved (canonical bucket, formatted amount). `excludeId`
 * skips a row (e.g. the one being edited).
 */
export function findDuplicateTransaction(
  input: TransactionInput,
  excludeId?: number,
  rawContextIds?: number[],
) {
  const clauses = [
    eq(transactions.date, input.date),
    eq(transactions.description, input.description),
    eq(transactions.category, input.category),
    eq(transactions.bucket, canonicalBucket(input.category, input.bucket)),
    eq(transactions.entryType, input.entryType),
    eq(transactions.amount, formatAmount(input.amount)),
  ];
  if (excludeId != null) clauses.push(ne(transactions.id, excludeId));
  const matches = getDb().select().from(transactions).where(and(...clauses)).all();
  if (rawContextIds === undefined) return matches[0] ?? null;
  const expected = [...new Set(rawContextIds)].sort((a, b) => a - b);
  for (const match of matches) {
    const actual = getDb()
      .select({ contextId: transactionContexts.contextId })
      .from(transactionContexts)
      .where(eq(transactionContexts.transactionId, match.id))
      .all()
      .map((row) => row.contextId)
      .sort((a, b) => a - b);
    if (
      actual.length === expected.length &&
      actual.every((id, index) => id === expected[index])
    ) {
      return match;
    }
  }
  return null;
}

export function createTransaction(raw: TransactionInput) {
  const input = transactionInputSchema.parse(raw);
  const db = getDb();
  return db
    .insert(transactions)
    .values({
      date: input.date,
      description: input.description,
      category: input.category,
      bucket: canonicalBucket(input.category, input.bucket),
      entryType: input.entryType,
      amount: formatAmount(input.amount),
    })
    .returning()
    .get();
}

export function updateTransaction(id: number, raw: TransactionInput) {
  const input = transactionInputSchema.parse(raw);
  const db = getDb();
  return (
    db
      .update(transactions)
      .set({
        date: input.date,
        description: input.description,
        category: input.category,
        bucket: canonicalBucket(input.category, input.bucket),
        entryType: input.entryType,
        amount: formatAmount(input.amount),
        updatedAt: sql`(datetime('now'))`,
      })
      .where(eq(transactions.id, id))
      .returning()
      .get() ?? null
  );
}

/**
 * Partial update for inline table editing: only description/category/bucket.
 * Amount, date, type, and reimbursement links are left untouched. The canonical
 * bucket still wins when the category has a managed definition, matching the
 * full edit form and import.
 */
export function updateTransactionFields(id: number, raw: TransactionFields) {
  const input = transactionFieldsSchema.parse(raw);
  const db = getDb();
  return (
    db
      .update(transactions)
      .set({
        description: input.description,
        category: input.category,
        bucket: canonicalBucket(input.category, input.bucket),
        updatedAt: sql`(datetime('now'))`,
      })
      .where(eq(transactions.id, id))
      .returning()
      .get() ?? null
  );
}

// ---- Bulk actions (multi-select in the transactions table) ----

export function bulkSetReviewed(ids: number[], reviewed: boolean) {
  if (ids.length === 0) return { updated: 0 };
  const before = captureBulkBefore(ids);
  const result = getDb()
    .update(transactions)
    .set({ reviewed, updatedAt: sql`(datetime('now'))` })
    .where(inArray(transactions.id, ids))
    .run();
  if (result.changes > 0) {
    recordUndo(
      "bulk-update",
      `Marked ${result.changes} ${reviewed ? "reviewed" : "unreviewed"}`,
      result.changes,
      { before },
    );
  }
  return { updated: result.changes };
}

export function bulkSetCategory(ids: number[], rawCategory: string) {
  if (ids.length === 0) return { updated: 0 };
  const category = transactionInputSchema.shape.category.parse(rawCategory);
  // A managed category carries its canonical bucket along; for an unmanaged
  // category each row keeps its existing bucket.
  const canonical = canonicalBucketMap().get(category);
  const before = captureBulkBefore(ids);
  const result = getDb()
    .update(transactions)
    .set({
      category,
      ...(canonical ? { bucket: canonical } : {}),
      updatedAt: sql`(datetime('now'))`,
    })
    .where(inArray(transactions.id, ids))
    .run();
  if (result.changes > 0) {
    recordUndo(
      "bulk-update",
      `Recategorized ${result.changes} to “${category}”`,
      result.changes,
      { before },
    );
  }
  return { updated: result.changes };
}

export function bulkSetBucket(ids: number[], rawBucket: string) {
  if (ids.length === 0) return { updated: 0 };
  const bucket = transactionInputSchema.shape.bucket.parse(rawBucket);
  const canonical = canonicalBucketMap();
  const db = getDb();
  const outcome = db.transaction((tx) => {
    const rows = tx
      .select({
        id: transactions.id,
        category: transactions.category,
        bucket: transactions.bucket,
        reviewed: transactions.reviewed,
      })
      .from(transactions)
      .where(inArray(transactions.id, ids))
      .all();
    const before = rows.map(({ id, category, bucket, reviewed }) => ({
      id,
      category,
      bucket,
      reviewed,
    }));
    // Canonical bucket wins for managed categories (same rule as inline edit
    // and import); rows whose category isn't managed take the requested bucket.
    const byBucket = new Map<string, number[]>();
    for (const row of rows) {
      const target = canonical.get(row.category) ?? bucket;
      const group = byBucket.get(target) ?? [];
      group.push(row.id);
      byBucket.set(target, group);
    }
    let updated = 0;
    for (const [target, groupIds] of byBucket) {
      const result = tx
        .update(transactions)
        .set({ bucket: target, updatedAt: sql`(datetime('now'))` })
        .where(inArray(transactions.id, groupIds))
        .run();
      updated += result.changes;
    }
    return { updated, before };
  });
  if (outcome.updated > 0) {
    recordUndo(
      "bulk-update",
      `Changed bucket of ${outcome.updated} to “${bucket}”`,
      outcome.updated,
      { before: outcome.before },
    );
  }
  return { updated: outcome.updated };
}

export function bulkDeleteTransactions(ids: number[]) {
  if (ids.length === 0) return { deleted: 0 };
  const db = getDb();
  const outcome = db.transaction((tx) => {
    // Capture the rows and their allocations so the delete is recoverable.
    const rows = tx
      .select()
      .from(transactions)
      .where(inArray(transactions.id, ids))
      .all();
    const allocations = tx
      .select()
      .from(reimbursementAllocations)
      .where(inArray(reimbursementAllocations.transactionId, ids))
      .all();
    const contextLinks = tx
      .select()
      .from(transactionContexts)
      .where(inArray(transactionContexts.transactionId, ids))
      .all();
    const debtPayments = tx
      .select()
      .from(personalDebtPayments)
      .where(inArray(personalDebtPayments.transactionId, ids))
      .all();
    // Cases stay for review; only their linked allocations are cascaded away by
    // the FK. Bump the affected cases so their derived balances refresh.
    const affectedCases = [...new Set(allocations.map((a) => a.caseId))];
    const affectedDebtCases = [...new Set(debtPayments.map((payment) => payment.caseId))];
    const result = tx
      .delete(transactions)
      .where(inArray(transactions.id, ids))
      .run();
    if (affectedCases.length > 0) {
      tx.update(reimbursementCases)
        .set({ updatedAt: sql`(datetime('now'))` })
        .where(inArray(reimbursementCases.id, affectedCases))
        .run();
    }
    if (affectedDebtCases.length > 0) {
      tx.update(personalDebtCases)
        .set({ updatedAt: sql`(datetime('now'))` })
        .where(inArray(personalDebtCases.id, affectedDebtCases))
        .run();
    }
    return { deleted: result.changes, rows, allocations, contextLinks, debtPayments };
  });
  if (outcome.deleted > 0) {
    recordUndo(
      "bulk-delete",
      `Deleted ${outcome.deleted} transaction${outcome.deleted === 1 ? "" : "s"}`,
      outcome.deleted,
      {
        transactions: outcome.rows,
        allocations: outcome.allocations,
        contextLinks: outcome.contextLinks,
        debtPayments: outcome.debtPayments,
      },
    );
  }
  return { deleted: outcome.deleted };
}

// ---- Split transactions (one purchase divided across categories) ----

export type SplitPart = {
  id: number;
  description: string;
  category: string;
  bucket: string;
  amount: string;
};

export function getSplitGroup(splitGroupId: string): SplitPart[] {
  return getDb()
    .select({
      id: transactions.id,
      description: transactions.description,
      category: transactions.category,
      bucket: transactions.bucket,
      amount: transactions.amount,
    })
    .from(transactions)
    .where(eq(transactions.splitGroupId, splitGroupId))
    .orderBy(asc(transactions.id))
    .all();
}

export type SplitGroupSummary = { count: number; total: number };

// Part count and total for each split group present on a page, so the list can
// annotate split rows even when their siblings are on another page.
export function getSplitGroupSummaries(
  splitGroupIds: string[],
): Map<string, SplitGroupSummary> {
  const map = new Map<string, SplitGroupSummary>();
  const ids = splitGroupIds.filter((id): id is string => Boolean(id));
  if (ids.length === 0) return map;
  const rows = getDb()
    .select({
      splitGroupId: transactions.splitGroupId,
      count: sql<number>`count(*)`,
      total: sql<number>`sum(cast(${transactions.amount} as real))`,
    })
    .from(transactions)
    .where(inArray(transactions.splitGroupId, ids))
    .groupBy(transactions.splitGroupId)
    .all();
  for (const row of rows) {
    if (row.splitGroupId) {
      map.set(row.splitGroupId, {
        count: Number(row.count),
        total: Number(row.total),
      });
    }
  }
  return map;
}

/**
 * Replace `replaceIds` (a single transaction, or all rows of an existing split
 * group) with `parts`, which must sum to the total being replaced. Parts become
 * ordinary transaction rows sharing one split_group_id, so every report keeps
 * working. Reimbursement links on the replaced rows are removed (their cases
 * stay and are bumped) because the underlying amounts change.
 */
export function saveSplitGroup(
  replaceIds: number[],
  rawParts: SplitPartInput[],
  splitGroupId?: string,
) {
  if (replaceIds.length === 0) {
    throw new Error("Missing the transaction to split.");
  }
  const parts = rawParts.map((part) => splitPartSchema.parse(part));
  if (parts.length < 2) {
    throw new Error("A split needs at least two parts.");
  }

  const canonical = canonicalBucketMap();
  const db = getDb();
  return db.transaction((tx) => {
    const sources = tx
      .select({
        id: transactions.id,
        date: transactions.date,
        entryType: transactions.entryType,
        amount: transactions.amount,
      })
      .from(transactions)
      .where(inArray(transactions.id, replaceIds))
      .all();
    if (sources.length !== replaceIds.length) {
      throw new Error(
        "The transaction to split no longer exists. Refresh and try again.",
      );
    }

    const totalCents = sources.reduce((sum, row) => sum + toCents(row.amount), 0);
    const partsCents = parts.reduce((sum, part) => sum + toCents(part.amount), 0);
    if (partsCents !== totalCents) {
      throw new Error(
        `Split parts must add up to ${formatAmount(totalCents / 100)}.`,
      );
    }

    const { date, entryType } = sources[0];
    const inheritedContextIds = tx
      .selectDistinct({ contextId: transactionContexts.contextId })
      .from(transactionContexts)
      .where(inArray(transactionContexts.transactionId, replaceIds))
      .all()
      .map((row) => row.contextId);

    const affectedCases = tx
      .selectDistinct({ caseId: reimbursementAllocations.caseId })
      .from(reimbursementAllocations)
      .where(inArray(reimbursementAllocations.transactionId, replaceIds))
      .all()
      .map((row) => row.caseId);
    const affectedDebtCases = tx
      .selectDistinct({ caseId: personalDebtPayments.caseId })
      .from(personalDebtPayments)
      .where(inArray(personalDebtPayments.transactionId, replaceIds))
      .all()
      .map((row) => row.caseId);
    tx.delete(transactions).where(inArray(transactions.id, replaceIds)).run();
    if (affectedCases.length > 0) {
      tx.update(reimbursementCases)
        .set({ updatedAt: sql`(datetime('now'))` })
        .where(inArray(reimbursementCases.id, affectedCases))
        .run();
    }

    const groupId = splitGroupId ?? randomUUID();
    const inserted = tx.insert(transactions)
      .values(
        parts.map((part) => ({
          date,
          description: part.description,
          category: part.category,
          bucket: canonical.get(part.category) ?? part.bucket,
          entryType,
          amount: formatAmount(part.amount),
          splitGroupId: groupId,
        })),
      )
      .returning({ id: transactions.id })
      .all();
    if (inheritedContextIds.length > 0) {
      tx.insert(transactionContexts)
        .values(
          inserted.flatMap((row) =>
            inheritedContextIds.map((contextId) => ({
              transactionId: row.id,
              contextId,
            })),
          ),
        )
        .run();
    }
    if (affectedDebtCases.length > 0) {
      tx.update(personalDebtCases)
        .set({ updatedAt: sql`(datetime('now'))` })
        .where(inArray(personalDebtCases.id, affectedDebtCases))
        .run();
    }
    if (affectedDebtCases.length > 0) {
      tx.update(personalDebtCases)
        .set({ updatedAt: sql`(datetime('now'))` })
        .where(inArray(personalDebtCases.id, affectedDebtCases))
        .run();
    }

    return { splitGroupId: groupId, count: parts.length };
  });
}

// `record` defaults to true; the create-flow rollback passes false so undoing a
// half-created transaction never lands in the recycle bin.
export function deleteTransaction(id: number, options?: { record?: boolean }) {
  const db = getDb();
  const outcome = db.transaction((tx) => {
    const allocations = tx
      .select()
      .from(reimbursementAllocations)
      .where(eq(reimbursementAllocations.transactionId, id))
      .all();
    const contextLinks = tx
      .select()
      .from(transactionContexts)
      .where(eq(transactionContexts.transactionId, id))
      .all();
    const debtPayments = tx
      .select()
      .from(personalDebtPayments)
      .where(eq(personalDebtPayments.transactionId, id))
      .all();
    const deleted =
      tx
      .delete(transactions)
      .where(eq(transactions.id, id))
      .returning()
      .get() ?? null;
    if (deleted && allocations.length > 0) {
      const caseIds = [...new Set(allocations.map((a) => a.caseId))];
      tx.update(reimbursementCases)
        .set({ updatedAt: sql`(datetime('now'))` })
        .where(inArray(reimbursementCases.id, caseIds))
        .run();
    }
    if (deleted && debtPayments.length > 0) {
      const caseIds = [...new Set(debtPayments.map((payment) => payment.caseId))];
      tx.update(personalDebtCases)
        .set({ updatedAt: sql`(datetime('now'))` })
        .where(inArray(personalDebtCases.id, caseIds))
        .run();
    }
    return { deleted, allocations, contextLinks, debtPayments };
  });
  if (outcome.deleted && options?.record !== false) {
    recordUndo("delete", "Deleted 1 transaction", 1, {
      transactions: [outcome.deleted],
      allocations: outcome.allocations,
      contextLinks: outcome.contextLinks,
      debtPayments: outcome.debtPayments,
    });
  }
  return outcome.deleted;
}

export function listDistinctValues(field: "category" | "bucket" | "description") {
  const db = getDb();
  const column =
    field === "category"
      ? transactions.category
      : field === "bucket"
        ? transactions.bucket
        : transactions.description;

  return db
    .selectDistinct({ value: column })
    .from(transactions)
    .where(sql`trim(${column}) != ''`)
    .orderBy(asc(column))
    .all()
    .map((row) => row.value);
}

export function createManyTransactions(rows: TransactionInput[]) {
  if (rows.length === 0) return { inserted: 0 };
  const db = getDb();
  const canonicalBuckets = canonicalBucketMap();
  const values = rows.map((raw) => {
    const input = transactionInputSchema.parse(raw);
    return {
      date: input.date,
      description: input.description,
      category: input.category,
      bucket: canonicalBuckets.get(input.category) ?? input.bucket,
      entryType: input.entryType,
      amount: formatAmount(input.amount),
    };
  });

  db.insert(transactions).values(values).run();
  return { inserted: values.length };
}

/**
 * Wipe all transactions and insert `rows` in one SQLite transaction.
 * Failed imports should not call this (caller must only invoke after a successful parse).
 */
export function replaceAllTransactions(rows: TransactionInput[]) {
  const canonicalBuckets = canonicalBucketMap();
  const prepared = rows.map((raw) => {
    const input = transactionInputSchema.parse(raw);
    return {
      value: {
        date: input.date,
        description: input.description,
        category: input.category,
        bucket: canonicalBuckets.get(input.category) ?? input.bucket,
        entryType: input.entryType,
        amount: formatAmount(input.amount),
      },
      contextIds: ensureContextIdsByNames(input.contextNames ?? []),
    };
  });

  const db = getDb();
  const previous = db.transaction((tx) => {
    // Snapshot the whole dataset (+ allocations) so a replace-all import is
    // recoverable from the recycle bin.
    const prevTransactions = tx.select().from(transactions).all();
    const prevAllocations = tx.select().from(reimbursementAllocations).all();
    const prevContextLinks = tx.select().from(transactionContexts).all();
    const prevDebtPayments = tx.select().from(personalDebtPayments).all();
    tx.delete(transactions).run();
    for (const item of prepared) {
      const inserted = tx
        .insert(transactions)
        .values(item.value)
        .returning({ id: transactions.id })
        .get();
      if (item.contextIds.length > 0) {
        tx.insert(transactionContexts)
          .values(
            item.contextIds.map((contextId) => ({
              transactionId: inserted.id,
              contextId,
            })),
          )
          .run();
      }
    }
    return { prevTransactions, prevAllocations, prevContextLinks, prevDebtPayments };
  });

  recordUndo(
    "import-replace",
    `Imported ${prepared.length} transaction${prepared.length === 1 ? "" : "s"} (replaced ${previous.prevTransactions.length})`,
    prepared.length,
    {
      transactions: previous.prevTransactions,
      allocations: previous.prevAllocations,
      contextLinks: previous.prevContextLinks,
      debtPayments: previous.prevDebtPayments,
    },
  );

  return { inserted: prepared.length };
}
