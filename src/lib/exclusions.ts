import { asc, notInArray, sql } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { excludedCategories, transactions } from "@/lib/db/schema";

export function listExcludedCategories(): string[] {
  const db = getDb();
  return db
    .select({ category: excludedCategories.category })
    .from(excludedCategories)
    .orderBy(asc(excludedCategories.category))
    .all()
    .map((row) => row.category);
}

/** Distinct categories from transactions, plus any excluded names not currently used. */
export function listCategoriesForSettings(): string[] {
  const db = getDb();
  const fromTx = db
    .selectDistinct({ category: transactions.category })
    .from(transactions)
    .where(sql`trim(${transactions.category}) != ''`)
    .all()
    .map((r) => r.category);

  const excluded = listExcludedCategories();
  return [...new Set([...fromTx, ...excluded])].sort((a, b) =>
    a.localeCompare(b),
  );
}

/** Replace the full exclusion set (Settings save). */
export function setExcludedCategories(names: string[]) {
  const cleaned = [
    ...new Set(names.map((n) => n.trim()).filter((n) => n.length > 0)),
  ];

  const db = getDb();
  db.transaction((tx) => {
    tx.delete(excludedCategories).run();
    if (cleaned.length === 0) return;
    tx.insert(excludedCategories)
      .values(cleaned.map((category) => ({ category })))
      .run();
  });
}

export function exclusionNotInClause(
  excluded: string[] = listExcludedCategories(),
) {
  if (excluded.length === 0) return undefined;
  return notInArray(transactions.category, excluded);
}
