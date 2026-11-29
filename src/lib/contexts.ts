import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { getDb } from "@/lib/db";
import {
  contexts,
  templateContexts,
  transactionContexts,
  transactionTemplates,
  transactions,
} from "@/lib/db/schema";
import { recordUndo } from "@/lib/undo";

export type ContextOption = {
  id: number;
  name: string;
  archived: boolean;
};

export type ManagedContext = ContextOption & {
  transactionCount: number;
  templateCount: number;
};

function cleanName(value: string) {
  const name = value.trim();
  if (!name) throw new Error("Context name is required.");
  if (name.length > 120) {
    throw new Error("Context name must be 120 characters or fewer.");
  }
  return name;
}

function sameName(a: string, b: string) {
  return a.localeCompare(b, undefined, { sensitivity: "accent" }) === 0;
}

function requireContext(id: number) {
  const row = getDb().select().from(contexts).where(eq(contexts.id, id)).get();
  if (!row) throw new Error("Context not found.");
  return row;
}

export function listManagedContexts(): ManagedContext[] {
  const db = getDb();
  const rows = db.select().from(contexts).orderBy(asc(contexts.name)).all();
  const transactionCounts = new Map(
    db
      .select({
        contextId: transactionContexts.contextId,
        count: sql<number>`count(*)`,
      })
      .from(transactionContexts)
      .groupBy(transactionContexts.contextId)
      .all()
      .map((row) => [row.contextId, Number(row.count)]),
  );
  const templateCounts = new Map(
    db
      .select({
        contextId: templateContexts.contextId,
        count: sql<number>`count(*)`,
      })
      .from(templateContexts)
      .groupBy(templateContexts.contextId)
      .all()
      .map((row) => [row.contextId, Number(row.count)]),
  );
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    archived: row.archived,
    transactionCount: transactionCounts.get(row.id) ?? 0,
    templateCount: templateCounts.get(row.id) ?? 0,
  }));
}

export function listContextOptions(includeArchived = false): ContextOption[] {
  return listManagedContexts()
    .filter((row) => includeArchived || !row.archived)
    .map(({ id, name, archived }) => ({ id, name, archived }));
}

export function createContext(rawName: string) {
  const name = cleanName(rawName);
  const collision = listManagedContexts().find((row) => sameName(row.name, name));
  if (collision) throw new Error(`Context "${collision.name}" already exists.`);
  return getDb().insert(contexts).values({ name }).returning().get();
}

export function renameContext(id: number, rawName: string) {
  const source = requireContext(id);
  const name = cleanName(rawName);
  const collision = listManagedContexts().find(
    (row) => row.id !== id && sameName(row.name, name),
  );
  if (collision) {
    throw new Error(`Context "${collision.name}" already exists. Use merge instead.`);
  }
  if (source.name === name) return source;
  return getDb()
    .update(contexts)
    .set({ name, updatedAt: sql`(datetime('now'))` })
    .where(eq(contexts.id, id))
    .returning()
    .get();
}

export function mergeContext(sourceId: number, targetId: number) {
  const source = requireContext(sourceId);
  const target = requireContext(targetId);
  if (source.id === target.id) throw new Error("Choose two different contexts.");
  if (target.archived) throw new Error("Restore the target context before merging.");
  const db = getDb();
  return db.transaction((tx) => {
    const transactionIds = tx
      .select({ id: transactionContexts.transactionId })
      .from(transactionContexts)
      .where(eq(transactionContexts.contextId, source.id))
      .all();
    for (const row of transactionIds) {
      tx.insert(transactionContexts)
        .values({ transactionId: row.id, contextId: target.id })
        .onConflictDoNothing()
        .run();
    }
    const templateIds = tx
      .select({ id: templateContexts.templateId })
      .from(templateContexts)
      .where(eq(templateContexts.contextId, source.id))
      .all();
    for (const row of templateIds) {
      tx.insert(templateContexts)
        .values({ templateId: row.id, contextId: target.id })
        .onConflictDoNothing()
        .run();
    }
    tx.delete(contexts).where(eq(contexts.id, source.id)).run();
    tx.update(contexts)
      .set({ updatedAt: sql`(datetime('now'))` })
      .where(eq(contexts.id, target.id))
      .run();
    return { merged: source.name, into: target.name };
  });
}

export function setContextArchived(id: number, archived: boolean) {
  requireContext(id);
  return getDb()
    .update(contexts)
    .set({ archived, updatedAt: sql`(datetime('now'))` })
    .where(eq(contexts.id, id))
    .returning()
    .get();
}

export function listTransactionContexts(
  transactionIds?: number[],
): Array<{ transactionId: number; id: number; name: string; archived: boolean }> {
  if (transactionIds && transactionIds.length === 0) return [];
  return getDb()
    .select({
      transactionId: transactionContexts.transactionId,
      id: contexts.id,
      name: contexts.name,
      archived: contexts.archived,
    })
    .from(transactionContexts)
    .innerJoin(contexts, eq(transactionContexts.contextId, contexts.id))
    .where(
      transactionIds
        ? inArray(transactionContexts.transactionId, transactionIds)
        : undefined,
    )
    .orderBy(asc(contexts.name))
    .all();
}

export function contextMapForTransactions(transactionIds: number[]) {
  const map = new Map<number, ContextOption[]>();
  for (const row of listTransactionContexts(transactionIds)) {
    const current = map.get(row.transactionId) ?? [];
    current.push({ id: row.id, name: row.name, archived: row.archived });
    map.set(row.transactionId, current);
  }
  return map;
}

export function contextIdsForTransactions(transactionIds: number[]) {
  const map = new Map<number, number[]>();
  if (transactionIds.length === 0) return map;
  const rows = getDb()
    .select({
      transactionId: transactionContexts.transactionId,
      contextId: transactionContexts.contextId,
    })
    .from(transactionContexts)
    .where(inArray(transactionContexts.transactionId, transactionIds))
    .all();
  for (const row of rows) {
    const current = map.get(row.transactionId) ?? [];
    current.push(row.contextId);
    map.set(row.transactionId, current);
  }
  return map;
}

function normalizeIds(rawIds: number[]) {
  return [...new Set(rawIds)].filter((id) => Number.isInteger(id) && id > 0);
}

export function setTransactionContexts(transactionId: number, rawIds: number[]) {
  const ids = normalizeIds(rawIds);
  const db = getDb();
  return db.transaction((tx) => {
    const transaction = tx
      .select({ id: transactions.id })
      .from(transactions)
      .where(eq(transactions.id, transactionId))
      .get();
    if (!transaction) throw new Error("Transaction not found.");
    if (ids.length > 0) {
      const found = tx
        .select({ id: contexts.id })
        .from(contexts)
        .where(inArray(contexts.id, ids))
        .all();
      if (found.length !== ids.length) throw new Error("One or more contexts no longer exist.");
    }
    tx.delete(transactionContexts)
      .where(eq(transactionContexts.transactionId, transactionId))
      .run();
    if (ids.length > 0) {
      tx.insert(transactionContexts)
        .values(ids.map((contextId) => ({ transactionId, contextId })))
        .run();
    }
    return ids;
  });
}

export function parseContextIds(formData: FormData) {
  return normalizeIds(
    formData.getAll("contextId").map((value) => Number(String(value))),
  );
}

export function parseContextNames(value: string) {
  const names: string[] = [];
  for (const raw of value.split(";")) {
    const name = raw.trim();
    if (name && !names.some((existing) => sameName(existing, name))) names.push(name);
  }
  return names;
}

export function ensureContextIdsByNames(rawNames: string[]) {
  const names = rawNames.map(cleanName);
  const ids: number[] = [];
  for (const name of names) {
    let row = listManagedContexts().find((item) => sameName(item.name, name));
    if (!row) row = { ...createContext(name), transactionCount: 0, templateCount: 0 };
    else if (row.archived) {
      row = {
        ...row,
        ...setContextArchived(row.id, false),
        archived: false,
      };
    }
    ids.push(row.id);
  }
  return normalizeIds(ids);
}

export function setTransactionContextsByNames(transactionId: number, names: string[]) {
  return setTransactionContexts(transactionId, ensureContextIdsByNames(names));
}

function captureBefore(ids: number[]) {
  const current = contextIdsForTransactions(ids);
  return ids.map((id) => ({ id, contextIds: current.get(id) ?? [] }));
}

export function bulkAddContext(
  transactionIdsRaw: number[],
  contextId: number,
  label?: string,
) {
  const transactionIds = normalizeIds(transactionIdsRaw);
  const context = requireContext(contextId);
  if (context.archived) throw new Error("Restore the context before assigning it.");
  if (transactionIds.length === 0) return { updated: 0 };
  const before = captureBefore(transactionIds);
  const db = getDb();
  const updated = db.transaction((tx) => {
    let changes = 0;
    for (const transactionId of transactionIds) {
      const result = tx
        .insert(transactionContexts)
        .values({ transactionId, contextId })
        .onConflictDoNothing()
        .run();
      changes += result.changes;
    }
    return changes;
  });
  if (updated > 0) {
    recordUndo("context-update", label ?? `Added context “${context.name}”`, updated, {
      before,
    });
  }
  return { updated };
}

export function bulkRemoveContext(transactionIdsRaw: number[], contextId: number) {
  const transactionIds = normalizeIds(transactionIdsRaw);
  const context = requireContext(contextId);
  if (transactionIds.length === 0) return { updated: 0 };
  const before = captureBefore(transactionIds);
  const result = getDb()
    .delete(transactionContexts)
    .where(
      and(
        inArray(transactionContexts.transactionId, transactionIds),
        eq(transactionContexts.contextId, contextId),
      ),
    )
    .run();
  if (result.changes > 0) {
    recordUndo("context-update", `Removed context “${context.name}”`, result.changes, {
      before,
    });
  }
  return { updated: result.changes };
}

export function bulkReplaceContexts(transactionIdsRaw: number[], rawContextIds: number[]) {
  const transactionIds = normalizeIds(transactionIdsRaw);
  const contextIds = normalizeIds(rawContextIds);
  if (transactionIds.length === 0) return { updated: 0 };
  if (contextIds.length > 0) {
    const found = getDb()
      .select({ id: contexts.id })
      .from(contexts)
      .where(inArray(contexts.id, contextIds))
      .all();
    if (found.length !== contextIds.length) throw new Error("One or more contexts no longer exist.");
  }
  const before = captureBefore(transactionIds);
  const db = getDb();
  db.transaction((tx) => {
    tx.delete(transactionContexts)
      .where(inArray(transactionContexts.transactionId, transactionIds))
      .run();
    if (contextIds.length > 0) {
      tx.insert(transactionContexts)
        .values(
          transactionIds.flatMap((transactionId) =>
            contextIds.map((contextId) => ({ transactionId, contextId })),
          ),
        )
        .run();
    }
  });
  recordUndo("context-update", "Replaced transaction contexts", transactionIds.length, {
    before,
  });
  return { updated: transactionIds.length };
}

export function listTemplateContexts(templateIds?: number[]) {
  if (templateIds && templateIds.length === 0) return [];
  return getDb()
    .select({
      templateId: templateContexts.templateId,
      id: contexts.id,
      name: contexts.name,
      archived: contexts.archived,
    })
    .from(templateContexts)
    .innerJoin(contexts, eq(templateContexts.contextId, contexts.id))
    .innerJoin(
      transactionTemplates,
      eq(templateContexts.templateId, transactionTemplates.id),
    )
    .where(templateIds ? inArray(templateContexts.templateId, templateIds) : undefined)
    .orderBy(asc(contexts.name))
    .all();
}

export function setTemplateContexts(templateId: number, rawIds: number[]) {
  const ids = normalizeIds(rawIds);
  const db = getDb();
  db.transaction((tx) => {
    if (ids.length > 0) {
      const found = tx
        .select({ id: contexts.id })
        .from(contexts)
        .where(inArray(contexts.id, ids))
        .all();
      if (found.length !== ids.length) {
        throw new Error("One or more contexts no longer exist.");
      }
    }
    tx.delete(templateContexts).where(eq(templateContexts.templateId, templateId)).run();
    if (ids.length > 0) {
      tx.insert(templateContexts)
        .values(ids.map((contextId) => ({ templateId, contextId })))
        .run();
    }
  });
}
