import { asc, desc, eq, inArray, ne, sql } from "drizzle-orm";
import { getDb } from "@/lib/db";
import {
  contexts,
  transactionContexts,
  transactions,
  type EntryType,
} from "@/lib/db/schema";
import {
  canonicalBucketMap,
} from "@/lib/transactions";
import { listActiveCategoryOptions } from "@/lib/category-manager";
import { contextMapForTransactions, contextIdsForTransactions } from "@/lib/contexts";
import { recordUndo } from "@/lib/undo";

type SuggestionSource = {
  id: number;
  description: string;
  entryType: EntryType;
};

type SuggestionHistory = {
  description: string;
  category: string;
  entryType: EntryType;
};

export type ContextCleanupRow = {
  id: number;
  date: string;
  description: string;
  entryType: EntryType;
  amount: string;
  category: string;
  bucket: string;
  contexts: Array<{ id: number; name: string; archived: boolean }>;
  hasTargetContext: boolean;
  suggestedCategory: string | null;
};

export type ContextCleanupPreview = {
  sourceCategory: string;
  context: { id: number; name: string };
  count: number;
  amount: number;
  firstDate: string | null;
  lastDate: string | null;
  suggestedCount: number;
  rows: ContextCleanupRow[];
};

export type ContextCleanupAssignment = {
  id: number;
  category: string;
};

function normalizedDescription(value: string) {
  return value.trim().replace(/\s+/g, " ").toLocaleLowerCase();
}

/**
 * Suggest a replacement only when the same description and entry type already
 * have usable category history. The most common category wins; alphabetical
 * order makes ties deterministic. Suggestions are evidence, never an automatic
 * write -- the cleanup workspace requires the user to apply them explicitly.
 */
export function suggestCategoriesFromHistory(
  sourceRows: SuggestionSource[],
  historyRows: SuggestionHistory[],
  allowedCategories: string[],
) {
  const allowed = new Set(allowedCategories);
  const history = new Map<string, Map<string, number>>();

  for (const row of historyRows) {
    if (!allowed.has(row.category)) continue;
    const description = normalizedDescription(row.description);
    if (!description) continue;
    const key = `${row.entryType}\u0000${description}`;
    const counts = history.get(key) ?? new Map<string, number>();
    counts.set(row.category, (counts.get(row.category) ?? 0) + 1);
    history.set(key, counts);
  }

  const suggestions = new Map<number, string>();
  for (const row of sourceRows) {
    const description = normalizedDescription(row.description);
    if (!description) continue;
    const counts = history.get(`${row.entryType}\u0000${description}`);
    if (!counts) continue;
    const best = [...counts.entries()].sort(
      ([aName, aCount], [bName, bCount]) =>
        bCount - aCount || aName.localeCompare(bName),
    )[0];
    if (best) suggestions.set(row.id, best[0]);
  }
  return suggestions;
}

function cleanSourceCategory(value: string) {
  const category = value.trim();
  if (!category) throw new Error("Choose the former category to clean up.");
  if (category.length > 120) throw new Error("Category is too long.");
  return category;
}

function requireActiveContext(contextId: number) {
  if (!Number.isInteger(contextId) || contextId <= 0) {
    throw new Error("Choose the context these transactions belong to.");
  }
  const context = getDb()
    .select({ id: contexts.id, name: contexts.name, archived: contexts.archived })
    .from(contexts)
    .where(eq(contexts.id, contextId))
    .get();
  if (!context) throw new Error("Context not found.");
  if (context.archived) throw new Error("Restore the context before using it.");
  return context;
}

export function previewContextCleanup(
  rawSourceCategory: string,
  contextId: number,
): ContextCleanupPreview {
  const sourceCategory = cleanSourceCategory(rawSourceCategory);
  const context = requireActiveContext(contextId);
  const db = getDb();
  const rows = db
    .select({
      id: transactions.id,
      date: transactions.date,
      description: transactions.description,
      entryType: transactions.entryType,
      amount: transactions.amount,
      category: transactions.category,
      bucket: transactions.bucket,
    })
    .from(transactions)
    .where(eq(transactions.category, sourceCategory))
    .orderBy(desc(transactions.date), desc(transactions.id))
    .all();

  const ids = rows.map((row) => row.id);
  const contextMap = contextMapForTransactions(ids);
  const activeCategories = listActiveCategoryOptions()
    .map((category) => category.name)
    .filter((name) => name !== sourceCategory);
  const historyRows = db
    .select({
      description: transactions.description,
      category: transactions.category,
      entryType: transactions.entryType,
    })
    .from(transactions)
    .where(ne(transactions.category, sourceCategory))
    .orderBy(asc(transactions.id))
    .all();
  const suggestions = suggestCategoriesFromHistory(
    rows.map(({ id, description, entryType }) => ({ id, description, entryType })),
    historyRows,
    activeCategories,
  );

  const dates = rows.map((row) => row.date).sort();
  const previewRows = rows.map((row) => {
    const rowContexts = contextMap.get(row.id) ?? [];
    return {
      ...row,
      contexts: rowContexts,
      hasTargetContext: rowContexts.some((item) => item.id === context.id),
      suggestedCategory: suggestions.get(row.id) ?? null,
    };
  });

  return {
    sourceCategory,
    context: { id: context.id, name: context.name },
    count: rows.length,
    amount: rows.reduce((total, row) => total + Number(row.amount), 0),
    firstDate: dates[0] ?? null,
    lastDate: dates.at(-1) ?? null,
    suggestedCount: suggestions.size,
    rows: previewRows,
  };
}

export function applyContextCleanup(
  rawSourceCategory: string,
  contextId: number,
  rawAssignments: ContextCleanupAssignment[],
) {
  const sourceCategory = cleanSourceCategory(rawSourceCategory);
  const context = requireActiveContext(contextId);
  const assignments = new Map<number, string>();
  for (const raw of rawAssignments) {
    const id = Number(raw.id);
    const category = String(raw.category ?? "").trim();
    if (!Number.isInteger(id) || id <= 0 || !category) {
      throw new Error("One or more cleanup choices are invalid.");
    }
    if (assignments.has(id)) throw new Error("A transaction was included more than once.");
    assignments.set(id, category);
  }
  if (assignments.size === 0) {
    throw new Error("Choose a replacement category for at least one transaction.");
  }

  const activeTargets = new Set(
    listActiveCategoryOptions()
      .map((category) => category.name)
      .filter((name) => name !== sourceCategory),
  );
  for (const category of assignments.values()) {
    if (!activeTargets.has(category)) {
      throw new Error(`Category "${category}" is no longer available.`);
    }
  }

  const ids = [...assignments.keys()];
  const db = getDb();
  const rows = db
    .select({
      id: transactions.id,
      category: transactions.category,
      bucket: transactions.bucket,
      reviewed: transactions.reviewed,
    })
    .from(transactions)
    .where(inArray(transactions.id, ids))
    .all();
  if (rows.length !== ids.length || rows.some((row) => row.category !== sourceCategory)) {
    throw new Error("Some transactions changed after the preview. Refresh and try again.");
  }

  const priorContexts = contextIdsForTransactions(ids);
  const before = rows.map((row) => ({
    ...row,
    contextIds: priorContexts.get(row.id) ?? [],
  }));
  const canonicalBuckets = canonicalBucketMap();
  const converted = db.transaction((tx) => {
    let updated = 0;
    for (const row of rows) {
      const category = assignments.get(row.id)!;
      const canonicalBucket = canonicalBuckets.get(category);
      const result = tx
        .update(transactions)
        .set({
          category,
          ...(canonicalBucket ? { bucket: canonicalBucket } : {}),
          updatedAt: sql`(datetime('now'))`,
        })
        .where(eq(transactions.id, row.id))
        .run();
      updated += result.changes;
      tx.insert(transactionContexts)
        .values({ transactionId: row.id, contextId: context.id })
        .onConflictDoNothing()
        .run();
    }
    return updated;
  });

  recordUndo(
    "category-context-cleanup",
    `Cleaned up ${converted} "${sourceCategory}" transaction${converted === 1 ? "" : "s"}`,
    converted,
    { before },
  );

  return {
    converted,
    sourceCategory,
    context: context.name,
  };
}
