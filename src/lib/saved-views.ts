import { asc, eq, sql } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { savedViews } from "@/lib/db/schema";

export type SavedViewRecord = { id: number; name: string; query: string };

export function listSavedViews(): SavedViewRecord[] {
  return getDb()
    .select({
      id: savedViews.id,
      name: savedViews.name,
      query: savedViews.query,
    })
    .from(savedViews)
    .orderBy(asc(savedViews.name))
    .all();
}

// Saving a name that already exists overwrites its query, so re-saving is an
// update. The query is stored without a leading "?".
export function saveView(rawName: string, rawQuery: string) {
  const name = rawName.trim();
  if (!name) throw new Error("View name is required.");
  if (name.length > 80) {
    throw new Error("View name must be 80 characters or fewer.");
  }
  const query = rawQuery.replace(/^\?/, "").slice(0, 500);
  getDb()
    .insert(savedViews)
    .values({ name, query })
    .onConflictDoUpdate({
      target: savedViews.name,
      set: { query, updatedAt: sql`(datetime('now'))` },
    })
    .run();
}

export function deleteSavedView(id: number) {
  getDb().delete(savedViews).where(eq(savedViews.id, id)).run();
}
