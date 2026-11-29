import { randomUUID } from "node:crypto";
import { existsSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  applyContextCleanup,
  previewContextCleanup,
  suggestCategoriesFromHistory,
} from "@/lib/context-cleanup";
import { closeDatabaseConnection, getDb } from "@/lib/db";
import {
  categoryDefinitions,
  contexts,
  transactionContexts,
  transactions,
} from "@/lib/db/schema";
import { listRecoverable, restoreUndo } from "@/lib/undo";
import { asc } from "drizzle-orm";

describe("suggestCategoriesFromHistory", () => {
  it("uses normalized description and matching entry-type history", () => {
    const suggestions = suggestCategoriesFromHistory(
      [
        { id: 1, description: "  Hotel   Indigo ", entryType: "spending" },
        { id: 2, description: "Hotel Indigo", entryType: "income" },
      ],
      [
        { description: "hotel indigo", category: "Lodging", entryType: "spending" },
        { description: "Hotel Indigo", category: "Refund", entryType: "income" },
      ],
      ["Lodging", "Refund"],
    );

    expect(Object.fromEntries(suggestions)).toEqual({
      1: "Lodging",
      2: "Refund",
    });
  });

  it("chooses the most common allowed category", () => {
    const suggestions = suggestCategoriesFromHistory(
      [{ id: 7, description: "Corner Cafe", entryType: "spending" }],
      [
        { description: "Corner Cafe", category: "Dining", entryType: "spending" },
        { description: "Corner Cafe", category: "Dining", entryType: "spending" },
        { description: "Corner Cafe", category: "Groceries", entryType: "spending" },
      ],
      ["Dining", "Groceries"],
    );

    expect(suggestions.get(7)).toBe("Dining");
  });

  it("uses alphabetical order to break an evidence tie", () => {
    const suggestions = suggestCategoriesFromHistory(
      [{ id: 9, description: "Transit Co", entryType: "spending" }],
      [
        { description: "Transit Co", category: "Travel", entryType: "spending" },
        { description: "Transit Co", category: "Transport", entryType: "spending" },
      ],
      ["Travel", "Transport"],
    );

    expect(suggestions.get(9)).toBe("Transport");
  });

  it("does not suggest archived or otherwise unavailable categories", () => {
    const suggestions = suggestCategoriesFromHistory(
      [{ id: 12, description: "Old Resort", entryType: "spending" }],
      [
        { description: "Old Resort", category: "Archived lodging", entryType: "spending" },
      ],
      ["Dining", "Lodging"],
    );

    expect(suggestions.has(12)).toBe(false);
  });
});

describe("category-context cleanup", () => {
  const databasePath = join(tmpdir(), `money-tracker-context-cleanup-${randomUUID()}.sqlite`);

  beforeAll(() => {
    process.env.DATABASE_PATH = databasePath;
  });

  afterAll(() => {
    closeDatabaseConnection();
    for (const suffix of ["", "-wal", "-shm"]) {
      const file = `${databasePath}${suffix}`;
      if (existsSync(file)) rmSync(file);
    }
    delete process.env.DATABASE_PATH;
  });

  it("recategorizes, retains contexts, applies canonical buckets, and undoes together", () => {
    const db = getDb();
    db.insert(categoryDefinitions)
      .values([
        { name: "Vacation", bucket: "Legacy" },
        { name: "Lodging", bucket: "Essential" },
        { name: "Dining", bucket: "Non-Essential" },
      ])
      .run();
    const vacation = db
      .insert(contexts)
      .values({ name: "Vacation" })
      .returning()
      .get();
    const work = db.insert(contexts).values({ name: "Work" }).returning().get();
    const inserted = db
      .insert(transactions)
      .values([
        {
          date: "2026-01-05",
          description: "Hotel Indigo",
          category: "Vacation",
          bucket: "Legacy",
          entryType: "spending",
          amount: "120.00",
        },
        {
          date: "2026-01-06",
          description: "Corner Cafe",
          category: "Vacation",
          bucket: "Legacy",
          entryType: "spending",
          amount: "25.00",
        },
        {
          date: "2025-10-01",
          description: "Hotel Indigo",
          category: "Lodging",
          bucket: "Essential",
          entryType: "spending",
          amount: "110.00",
        },
      ])
      .returning()
      .all();
    db.insert(transactionContexts)
      .values({ transactionId: inserted[0].id, contextId: work.id })
      .run();

    const preview = previewContextCleanup("Vacation", vacation.id);
    expect(preview.count).toBe(2);
    expect(preview.rows.find((row) => row.id === inserted[0].id)?.suggestedCategory).toBe(
      "Lodging",
    );

    const result = applyContextCleanup("Vacation", vacation.id, [
      { id: inserted[0].id, category: "Lodging" },
      { id: inserted[1].id, category: "Dining" },
    ]);
    expect(result.converted).toBe(2);

    const updated = db
      .select({ id: transactions.id, category: transactions.category, bucket: transactions.bucket })
      .from(transactions)
      .orderBy(asc(transactions.id))
      .all();
    expect(updated.slice(0, 2)).toEqual([
      { id: inserted[0].id, category: "Lodging", bucket: "Essential" },
      { id: inserted[1].id, category: "Dining", bucket: "Non-Essential" },
    ]);
    const updatedLinks = db
      .select({ transactionId: transactionContexts.transactionId, contextId: transactionContexts.contextId })
      .from(transactionContexts)
      .orderBy(asc(transactionContexts.transactionId), asc(transactionContexts.contextId))
      .all();
    expect(updatedLinks).toEqual([
      { transactionId: inserted[0].id, contextId: vacation.id },
      { transactionId: inserted[0].id, contextId: work.id },
      { transactionId: inserted[1].id, contextId: vacation.id },
    ]);

    const operation = listRecoverable().find(
      (item) => item.kind === "category-context-cleanup",
    );
    expect(operation).toBeDefined();
    restoreUndo(operation!.id);

    const restored = db
      .select({ id: transactions.id, category: transactions.category, bucket: transactions.bucket })
      .from(transactions)
      .orderBy(asc(transactions.id))
      .all();
    expect(restored.slice(0, 2)).toEqual([
      { id: inserted[0].id, category: "Vacation", bucket: "Legacy" },
      { id: inserted[1].id, category: "Vacation", bucket: "Legacy" },
    ]);
    const restoredLinks = db
      .select({ transactionId: transactionContexts.transactionId, contextId: transactionContexts.contextId })
      .from(transactionContexts)
      .all();
    expect(restoredLinks).toEqual([
      { transactionId: inserted[0].id, contextId: work.id },
    ]);
  });
});
