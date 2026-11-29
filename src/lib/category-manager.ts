import { asc, eq, or, sql } from "drizzle-orm";
import { getDb } from "@/lib/db";
import {
  bucketDefinitions,
  categoryDefinitions,
  excludedCategories,
  transactions,
  type EntryType,
} from "@/lib/db/schema";

export type ManagedCategory = {
  name: string;
  bucket: string;
  archived: boolean;
  transactionCount: number;
  isExplicit: boolean;
};

export type ManagedBucket = {
  name: string;
  archived: boolean;
  transactionCount: number;
  categoryCount: number;
  isExplicit: boolean;
};

function cleanName(value: string, label: string) {
  const cleaned = value.trim();
  if (!cleaned) throw new Error(`${label} is required.`);
  if (cleaned.length > 120) {
    throw new Error(`${label} must be 120 characters or fewer.`);
  }
  return cleaned;
}

function sameName(a: string, b: string) {
  return a.localeCompare(b, undefined, { sensitivity: "accent" }) === 0;
}

function findByName<T extends { name: string }>(rows: T[], name: string) {
  return rows.find((row) => sameName(row.name, name));
}

export function listManagedCategories(): ManagedCategory[] {
  const db = getDb();
  const definitions = db
    .select()
    .from(categoryDefinitions)
    .orderBy(asc(categoryDefinitions.name))
    .all();
  const usage = db
    .select({
      name: transactions.category,
      bucket: transactions.bucket,
      transactionCount: sql<number>`count(*)`,
    })
    .from(transactions)
    .groupBy(transactions.category, transactions.bucket)
    .all();

  const usageByCategory = new Map<
    string,
    { transactionCount: number; buckets: { name: string; count: number }[] }
  >();
  for (const row of usage) {
    const current = usageByCategory.get(row.name) ?? {
      transactionCount: 0,
      buckets: [],
    };
    const count = Number(row.transactionCount);
    current.transactionCount += count;
    current.buckets.push({ name: row.bucket, count });
    usageByCategory.set(row.name, current);
  }

  const definitionMap = new Map(definitions.map((row) => [row.name, row]));
  const names = new Set([...definitionMap.keys(), ...usageByCategory.keys()]);

  return [...names]
    .map((name) => {
      const definition = definitionMap.get(name);
      const categoryUsage = usageByCategory.get(name);
      const inferredBucket = [...(categoryUsage?.buckets ?? [])].sort(
        (a, b) => b.count - a.count || a.name.localeCompare(b.name),
      )[0]?.name;

      return {
        name,
        bucket: definition?.bucket ?? inferredBucket ?? "Unassigned",
        archived: definition?.archived ?? false,
        transactionCount: categoryUsage?.transactionCount ?? 0,
        isExplicit: Boolean(definition),
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

export function listManagedBuckets(): ManagedBucket[] {
  const db = getDb();
  const definitions = db
    .select()
    .from(bucketDefinitions)
    .orderBy(asc(bucketDefinitions.name))
    .all();
  const transactionUsage = db
    .select({
      name: transactions.bucket,
      transactionCount: sql<number>`count(*)`,
    })
    .from(transactions)
    .groupBy(transactions.bucket)
    .all();
  const categoryUsage = listManagedCategories();

  const definitionMap = new Map(definitions.map((row) => [row.name, row]));
  const transactionMap = new Map(
    transactionUsage.map((row) => [row.name, Number(row.transactionCount)]),
  );
  const categoryMap = new Map<string, number>();
  for (const category of categoryUsage) {
    categoryMap.set(category.bucket, (categoryMap.get(category.bucket) ?? 0) + 1);
  }
  const names = new Set([
    ...definitionMap.keys(),
    ...transactionMap.keys(),
    ...categoryMap.keys(),
  ]);

  return [...names]
    .map((name) => ({
      name,
      archived: definitionMap.get(name)?.archived ?? false,
      transactionCount: transactionMap.get(name) ?? 0,
      categoryCount: categoryMap.get(name) ?? 0,
      isExplicit: definitionMap.has(name),
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export function listActiveCategoryOptions() {
  const archivedBuckets = new Set(
    listManagedBuckets()
      .filter((bucket) => bucket.archived)
      .map((bucket) => bucket.name),
  );
  return listManagedCategories()
    .filter(
      (category) =>
        !category.archived && !archivedBuckets.has(category.bucket),
    )
    .map(({ name, bucket }) => ({ name, bucket }));
}

export function listActiveBucketNames() {
  return listManagedBuckets()
    .filter((bucket) => !bucket.archived)
    .map((bucket) => bucket.name);
}

export type EntryOptions = {
  categories: { name: string; bucket: string }[];
  buckets: string[];
};

/**
 * New-entry suggestions split by entry type. A category or bucket that history
 * shows only on income (or only on spending) is offered for that type only;
 * anything never used yet — freshly created definitions — is offered for both,
 * so curated options never disappear. Archived items are already excluded by
 * the active-options helpers. Datalists only suggest, so this narrows noise
 * without preventing the user from typing any value.
 */
export function listEntryOptionsByType(): Record<EntryType, EntryOptions> {
  const db = getDb();
  const typesByValue = (
    column: typeof transactions.category | typeof transactions.bucket,
  ) => {
    const rows = db
      .select({ value: column, entryType: transactions.entryType })
      .from(transactions)
      .where(sql`trim(${column}) != ''`)
      .groupBy(column, transactions.entryType)
      .all();
    const map = new Map<string, Set<EntryType>>();
    for (const row of rows) {
      const seen = map.get(row.value) ?? new Set<EntryType>();
      seen.add(row.entryType);
      map.set(row.value, seen);
    }
    return map;
  };

  const categoryTypes = typesByValue(transactions.category);
  const bucketTypes = typesByValue(transactions.bucket);
  const categories = listActiveCategoryOptions();
  const buckets = listActiveBucketNames();

  const optionsFor = (entryType: EntryType): EntryOptions => ({
    categories: categories.filter((category) => {
      const seen = categoryTypes.get(category.name);
      return !seen || seen.has(entryType);
    }),
    buckets: buckets.filter((bucket) => {
      const seen = bucketTypes.get(bucket);
      return !seen || seen.has(entryType);
    }),
  });

  return { income: optionsFor("income"), spending: optionsFor("spending") };
}

function requireCategory(name: string) {
  const category = findByName(listManagedCategories(), name);
  if (!category) throw new Error(`Category "${name}" does not exist.`);
  return category;
}

function requireBucket(name: string) {
  const bucket = findByName(listManagedBuckets(), name);
  if (!bucket) throw new Error(`Bucket "${name}" does not exist.`);
  return bucket;
}

function requireActiveBucket(name: string) {
  const bucket = requireBucket(name);
  if (bucket.archived) throw new Error(`Bucket "${bucket.name}" is archived.`);
  return bucket;
}

export function createBucket(rawName: string) {
  const name = cleanName(rawName, "Bucket name");
  if (findByName(listManagedBuckets(), name)) {
    throw new Error(`Bucket "${name}" already exists.`);
  }
  getDb().insert(bucketDefinitions).values({ name }).run();
}

export function createCategory(rawName: string, rawBucket: string) {
  const name = cleanName(rawName, "Category name");
  const bucket = requireActiveBucket(cleanName(rawBucket, "Bucket")).name;
  if (findByName(listManagedCategories(), name)) {
    throw new Error(`Category "${name}" already exists.`);
  }
  getDb().insert(categoryDefinitions).values({ name, bucket }).run();
}

export function setCategoryBucket(rawName: string, rawBucket: string) {
  const category = requireCategory(cleanName(rawName, "Category"));
  const bucket = requireActiveBucket(cleanName(rawBucket, "Bucket")).name;
  const db = getDb();
  db.transaction((tx) => {
    tx.insert(categoryDefinitions)
      .values({
        name: category.name,
        bucket,
        archived: category.archived,
      })
      .onConflictDoUpdate({
        target: categoryDefinitions.name,
        set: { bucket, updatedAt: sql`(datetime('now'))` },
      })
      .run();
    tx.update(transactions)
      .set({ bucket, updatedAt: sql`(datetime('now'))` })
      .where(eq(transactions.category, category.name))
      .run();
  });
}

export function renameCategory(rawSource: string, rawTarget: string) {
  const source = requireCategory(cleanName(rawSource, "Category"));
  const target = cleanName(rawTarget, "New category name");
  const collision = findByName(listManagedCategories(), target);
  if (collision && collision.name !== source.name) {
    throw new Error(`Category "${collision.name}" already exists. Use merge instead.`);
  }
  if (target === source.name) return;

  const db = getDb();
  db.transaction((tx) => {
    tx.insert(categoryDefinitions)
      .values({
        name: target,
        bucket: source.bucket,
        archived: source.archived,
      })
      .run();
    tx.update(transactions)
      .set({
        category: target,
        bucket: source.bucket,
        updatedAt: sql`(datetime('now'))`,
      })
      .where(eq(transactions.category, source.name))
      .run();

    const wasExcluded = tx
      .select()
      .from(excludedCategories)
      .where(eq(excludedCategories.category, source.name))
      .get();
    if (wasExcluded) {
      tx.insert(excludedCategories)
        .values({ category: target })
        .onConflictDoNothing()
        .run();
    }
    tx.delete(excludedCategories)
      .where(eq(excludedCategories.category, source.name))
      .run();
    tx.delete(categoryDefinitions)
      .where(eq(categoryDefinitions.name, source.name))
      .run();
  });
}

export function mergeCategory(rawSource: string, rawTarget: string) {
  const source = requireCategory(cleanName(rawSource, "Source category"));
  const target = requireCategory(cleanName(rawTarget, "Target category"));
  if (source.name === target.name) {
    throw new Error("Choose two different categories to merge.");
  }
  if (target.archived) throw new Error("Restore the target category before merging.");
  requireActiveBucket(target.bucket);

  const db = getDb();
  db.transaction((tx) => {
    tx.insert(categoryDefinitions)
      .values({ name: target.name, bucket: target.bucket, archived: false })
      .onConflictDoUpdate({
        target: categoryDefinitions.name,
        set: {
          bucket: target.bucket,
          archived: false,
          updatedAt: sql`(datetime('now'))`,
        },
      })
      .run();
    tx.update(transactions)
      .set({
        category: target.name,
        bucket: target.bucket,
        updatedAt: sql`(datetime('now'))`,
      })
      .where(
        or(
          eq(transactions.category, source.name),
          eq(transactions.category, target.name),
        ),
      )
      .run();

    const sourceExcluded = tx
      .select()
      .from(excludedCategories)
      .where(eq(excludedCategories.category, source.name))
      .get();
    if (sourceExcluded) {
      tx.insert(excludedCategories)
        .values({ category: target.name })
        .onConflictDoNothing()
        .run();
    }
    tx.delete(excludedCategories)
      .where(eq(excludedCategories.category, source.name))
      .run();
    tx.delete(categoryDefinitions)
      .where(eq(categoryDefinitions.name, source.name))
      .run();
  });
}

export function setCategoryArchived(rawName: string, archived: boolean) {
  const category = requireCategory(cleanName(rawName, "Category"));
  if (!archived) requireActiveBucket(category.bucket);
  getDb()
    .insert(categoryDefinitions)
    .values({ name: category.name, bucket: category.bucket, archived })
    .onConflictDoUpdate({
      target: categoryDefinitions.name,
      set: { archived, updatedAt: sql`(datetime('now'))` },
    })
    .run();
}

export function renameBucket(rawSource: string, rawTarget: string) {
  const source = requireBucket(cleanName(rawSource, "Bucket"));
  const target = cleanName(rawTarget, "New bucket name");
  const collision = findByName(listManagedBuckets(), target);
  if (collision && collision.name !== source.name) {
    throw new Error(`Bucket "${collision.name}" already exists. Use merge instead.`);
  }
  if (target === source.name) return;

  const db = getDb();
  db.transaction((tx) => {
    tx.insert(bucketDefinitions)
      .values({ name: target, archived: source.archived })
      .run();
    tx.update(transactions)
      .set({ bucket: target, updatedAt: sql`(datetime('now'))` })
      .where(eq(transactions.bucket, source.name))
      .run();
    tx.update(categoryDefinitions)
      .set({ bucket: target, updatedAt: sql`(datetime('now'))` })
      .where(eq(categoryDefinitions.bucket, source.name))
      .run();
    tx.delete(bucketDefinitions)
      .where(eq(bucketDefinitions.name, source.name))
      .run();
  });
}

export function mergeBucket(rawSource: string, rawTarget: string) {
  const source = requireBucket(cleanName(rawSource, "Source bucket"));
  const target = requireBucket(cleanName(rawTarget, "Target bucket"));
  if (source.name === target.name) {
    throw new Error("Choose two different buckets to merge.");
  }
  if (target.archived) throw new Error("Restore the target bucket before merging.");

  const db = getDb();
  db.transaction((tx) => {
    tx.insert(bucketDefinitions)
      .values({ name: target.name, archived: false })
      .onConflictDoUpdate({
        target: bucketDefinitions.name,
        set: { archived: false, updatedAt: sql`(datetime('now'))` },
      })
      .run();
    tx.update(transactions)
      .set({ bucket: target.name, updatedAt: sql`(datetime('now'))` })
      .where(
        or(
          eq(transactions.bucket, source.name),
          eq(transactions.bucket, target.name),
        ),
      )
      .run();
    tx.update(categoryDefinitions)
      .set({ bucket: target.name, updatedAt: sql`(datetime('now'))` })
      .where(eq(categoryDefinitions.bucket, source.name))
      .run();
    tx.delete(bucketDefinitions)
      .where(eq(bucketDefinitions.name, source.name))
      .run();
  });
}

export function setBucketArchived(rawName: string, archived: boolean) {
  const bucket = requireBucket(cleanName(rawName, "Bucket"));
  if (archived) {
    const activeCategory = listManagedCategories().find(
      (category) => category.bucket === bucket.name && !category.archived,
    );
    if (activeCategory) {
      throw new Error(
        `Reassign or archive category "${activeCategory.name}" before archiving this bucket.`,
      );
    }
  }
  getDb()
    .insert(bucketDefinitions)
    .values({ name: bucket.name, archived })
    .onConflictDoUpdate({
      target: bucketDefinitions.name,
      set: { archived, updatedAt: sql`(datetime('now'))` },
    })
    .run();
}
