import { asc, desc, eq, sql } from "drizzle-orm";
import { getDb } from "@/lib/db";
import {
  netWorthAccounts,
  netWorthBalances,
  netWorthSnapshots,
  type NetWorthAccount,
} from "@/lib/db/schema";
import { formatAmount } from "@/lib/validation";
import {
  entryAmountFromStorage,
  isLiabilityType,
  isNetWorthAccountType,
  netWorthTotals,
  storageAmountFromEntry,
  type NetWorthAccountType,
  type NetWorthBalanceLine,
  type NetWorthImportAccount,
  type NetWorthImportSnapshot,
  type NetWorthSnapshotView,
} from "@/lib/net-worth-core";

export type NetWorthAccountInput = {
  name: string;
  institution?: string;
  type: string;
};

function cleanText(value: string | undefined, label: string, max: number) {
  const cleaned = (value ?? "").trim();
  if (cleaned.length > max) {
    throw new Error(`${label} must be ${max} characters or fewer.`);
  }
  return cleaned;
}

function requireAccountType(raw: string): NetWorthAccountType {
  const trimmed = raw.trim();
  if (!isNetWorthAccountType(trimmed)) {
    throw new Error("Choose a valid account type.");
  }
  return trimmed;
}

function validateAccountInput(raw: NetWorthAccountInput) {
  const name = cleanText(raw.name, "Account name", 120);
  if (!name) throw new Error("Account name is required.");
  return {
    name,
    institution: cleanText(raw.institution, "Institution", 120),
    type: requireAccountType(raw.type),
  };
}

function findAccountByName(name: string) {
  const needle = name.trim().toLowerCase();
  return (
    getDb()
      .select()
      .from(netWorthAccounts)
      .all()
      .find((row) => row.name.toLowerCase() === needle) ?? null
  );
}

function nextSortOrder() {
  const row = getDb()
    .select({
      max: sql<number>`coalesce(max(${netWorthAccounts.sortOrder}), -1)`,
    })
    .from(netWorthAccounts)
    .get();
  return Number(row?.max ?? -1) + 1;
}

function balancesForSnapshot(snapshotId: number): NetWorthBalanceLine[] {
  return getDb()
    .select({
      accountId: netWorthAccounts.id,
      name: netWorthAccounts.name,
      institution: netWorthAccounts.institution,
      type: netWorthAccounts.type,
      archived: netWorthAccounts.archived,
      sortOrder: netWorthAccounts.sortOrder,
      amount: netWorthBalances.amount,
    })
    .from(netWorthBalances)
    .innerJoin(
      netWorthAccounts,
      eq(netWorthAccounts.id, netWorthBalances.accountId),
    )
    .where(eq(netWorthBalances.snapshotId, snapshotId))
    .orderBy(asc(netWorthAccounts.sortOrder), asc(netWorthAccounts.id))
    .all()
    .map((row) => ({
      ...row,
      amount: Number(row.amount),
    }));
}

function viewForSnapshot(
  snapshot: typeof netWorthSnapshots.$inferSelect,
): NetWorthSnapshotView {
  const balances = balancesForSnapshot(snapshot.id);
  return {
    id: snapshot.id,
    date: snapshot.date,
    createdAt: snapshot.createdAt,
    updatedAt: snapshot.updatedAt,
    totals: netWorthTotals(balances),
    balances,
  };
}

export function listNetWorthAccounts(includeArchived = true): NetWorthAccount[] {
  const rows = getDb()
    .select()
    .from(netWorthAccounts)
    .orderBy(asc(netWorthAccounts.sortOrder), asc(netWorthAccounts.id))
    .all();
  return includeArchived ? rows : rows.filter((row) => !row.archived);
}

export function getNetWorthAccount(id: number) {
  return (
    getDb()
      .select()
      .from(netWorthAccounts)
      .where(eq(netWorthAccounts.id, id))
      .get() ?? null
  );
}

export function createNetWorthAccount(raw: NetWorthAccountInput) {
  const input = validateAccountInput(raw);
  if (findAccountByName(input.name)) {
    throw new Error(`Account "${input.name}" already exists.`);
  }
  return getDb()
    .insert(netWorthAccounts)
    .values({ ...input, sortOrder: nextSortOrder() })
    .returning()
    .get();
}

export function updateNetWorthAccount(id: number, raw: NetWorthAccountInput) {
  const existing = getNetWorthAccount(id);
  if (!existing) return null;
  const input = validateAccountInput(raw);
  const collision = findAccountByName(input.name);
  if (collision && collision.id !== id) {
    throw new Error(`Account "${collision.name}" already exists.`);
  }
  const typeChangedAcrossLiability =
    isLiabilityType(existing.type) !== isLiabilityType(input.type);

  const db = getDb();
  return db.transaction((tx) => {
    const updated =
      tx
        .update(netWorthAccounts)
        .set({ ...input, updatedAt: sql`(datetime('now'))` })
        .where(eq(netWorthAccounts.id, id))
        .returning()
        .get() ?? null;
    if (updated && typeChangedAcrossLiability) {
      const rows = tx
        .select()
        .from(netWorthBalances)
        .where(eq(netWorthBalances.accountId, id))
        .all();
      for (const row of rows) {
        tx.update(netWorthBalances)
          .set({
            amount: formatAmount(-Number(row.amount)),
            updatedAt: sql`(datetime('now'))`,
          })
          .where(eq(netWorthBalances.id, row.id))
          .run();
      }
    }
    return updated;
  });
}

export function setNetWorthAccountArchived(id: number, archived: boolean) {
  return (
    getDb()
      .update(netWorthAccounts)
      .set({ archived, updatedAt: sql`(datetime('now'))` })
      .where(eq(netWorthAccounts.id, id))
      .returning()
      .get() ?? null
  );
}

export function deleteNetWorthAccount(id: number) {
  const linked = getDb()
    .select({ id: netWorthBalances.id })
    .from(netWorthBalances)
    .where(eq(netWorthBalances.accountId, id))
    .get();
  if (linked) {
    throw new Error(
      "Archive this account instead — it still appears on historical snapshots.",
    );
  }
  return (
    getDb()
      .delete(netWorthAccounts)
      .where(eq(netWorthAccounts.id, id))
      .returning()
      .get() ?? null
  );
}

export function moveNetWorthAccount(id: number, direction: "up" | "down") {
  const rows = listNetWorthAccounts(true);
  const index = rows.findIndex((row) => row.id === id);
  if (index < 0) return null;
  const swapWith = direction === "up" ? index - 1 : index + 1;
  if (swapWith < 0 || swapWith >= rows.length) return rows[index];
  const current = rows[index];
  const other = rows[swapWith];
  const db = getDb();
  db.transaction((tx) => {
    tx.update(netWorthAccounts)
      .set({ sortOrder: other.sortOrder, updatedAt: sql`(datetime('now'))` })
      .where(eq(netWorthAccounts.id, current.id))
      .run();
    tx.update(netWorthAccounts)
      .set({ sortOrder: current.sortOrder, updatedAt: sql`(datetime('now'))` })
      .where(eq(netWorthAccounts.id, other.id))
      .run();
  });
  return getNetWorthAccount(id);
}

export function listNetWorthSnapshots(): NetWorthSnapshotView[] {
  return getDb()
    .select()
    .from(netWorthSnapshots)
    .orderBy(desc(netWorthSnapshots.date), desc(netWorthSnapshots.id))
    .all()
    .map(viewForSnapshot);
}

export function getNetWorthSnapshot(id: number): NetWorthSnapshotView | null {
  const snapshot = getDb()
    .select()
    .from(netWorthSnapshots)
    .where(eq(netWorthSnapshots.id, id))
    .get();
  return snapshot ? viewForSnapshot(snapshot) : null;
}

export function getNetWorthSnapshotByDate(
  date: string,
): NetWorthSnapshotView | null {
  const snapshot = getDb()
    .select()
    .from(netWorthSnapshots)
    .where(eq(netWorthSnapshots.date, date))
    .get();
  return snapshot ? viewForSnapshot(snapshot) : null;
}

export function latestNetWorthSnapshot(): NetWorthSnapshotView | null {
  return listNetWorthSnapshots()[0] ?? null;
}

export function netWorthSnapshotDates(): string[] {
  return getDb()
    .select({ date: netWorthSnapshots.date })
    .from(netWorthSnapshots)
    .orderBy(desc(netWorthSnapshots.date))
    .all()
    .map((row) => row.date);
}

export function countNetWorthSnapshots() {
  const row = getDb()
    .select({ count: sql<number>`count(*)` })
    .from(netWorthSnapshots)
    .get();
  return Number(row?.count ?? 0);
}

function requireDate(date: string) {
  const trimmed = date.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    throw new Error("Date must be a valid calendar date.");
  }
  return trimmed;
}

export function saveNetWorthSnapshot(raw: {
  date: string;
  snapshotId?: number;
  balances: Array<{ accountId: number; amount: string }>;
}) {
  const date = requireDate(raw.date);
  if (raw.balances.length === 0) {
    throw new Error("Add at least one account before saving a snapshot.");
  }
  const accounts = listNetWorthAccounts(true);
  const byId = new Map(accounts.map((account) => [account.id, account]));
  const seen = new Set<number>();
  const lines = raw.balances.map((line) => {
    const account = byId.get(line.accountId);
    if (!account) throw new Error("One of the accounts no longer exists.");
    if (seen.has(account.id)) {
      throw new Error(`Account "${account.name}" is listed twice.`);
    }
    seen.add(account.id);
    return {
      accountId: account.id,
      amount: storageAmountFromEntry(account.type, line.amount),
    };
  });

  const db = getDb();
  return db.transaction((tx) => {
    const existingByDate = tx
      .select()
      .from(netWorthSnapshots)
      .where(eq(netWorthSnapshots.date, date))
      .get();
    let snapshotId = raw.snapshotId;
    if (snapshotId) {
      const current = tx
        .select()
        .from(netWorthSnapshots)
        .where(eq(netWorthSnapshots.id, snapshotId))
        .get();
      if (!current) throw new Error("Snapshot not found.");
      if (existingByDate && existingByDate.id !== snapshotId) {
        throw new Error("A snapshot already exists for that date.");
      }
      tx.update(netWorthSnapshots)
        .set({ date, updatedAt: sql`(datetime('now'))` })
        .where(eq(netWorthSnapshots.id, snapshotId))
        .run();
      tx.delete(netWorthBalances)
        .where(eq(netWorthBalances.snapshotId, snapshotId))
        .run();
    } else if (existingByDate) {
      snapshotId = existingByDate.id;
      tx.update(netWorthSnapshots)
        .set({ updatedAt: sql`(datetime('now'))` })
        .where(eq(netWorthSnapshots.id, snapshotId))
        .run();
      tx.delete(netWorthBalances)
        .where(eq(netWorthBalances.snapshotId, snapshotId))
        .run();
    } else {
      snapshotId = tx
        .insert(netWorthSnapshots)
        .values({ date })
        .returning({ id: netWorthSnapshots.id })
        .get()!.id;
    }
    for (const line of lines) {
      tx.insert(netWorthBalances)
        .values({
          snapshotId,
          accountId: line.accountId,
          amount: line.amount,
        })
        .run();
    }
    return snapshotId;
  });
}

export function deleteNetWorthSnapshot(id: number) {
  return (
    getDb()
      .delete(netWorthSnapshots)
      .where(eq(netWorthSnapshots.id, id))
      .returning()
      .get() ?? null
  );
}

/**
 * Replace accounts and snapshots from an Excel bootstrap. Callers must not
 * touch transactions — this deletes only the three net-worth tables.
 */
export function replaceAllNetWorth(data: {
  accounts: NetWorthImportAccount[];
  snapshots: NetWorthImportSnapshot[];
}) {
  if (data.snapshots.length === 0) {
    throw new Error("No valid net worth snapshots found.");
  }
  const db = getDb();
  db.transaction((tx) => {
    tx.delete(netWorthBalances).run();
    tx.delete(netWorthSnapshots).run();
    tx.delete(netWorthAccounts).run();
    const ids = new Map<string, number>();
    for (const account of data.accounts) {
      const row = tx
        .insert(netWorthAccounts)
        .values({
          name: account.name,
          institution: account.institution,
          type: account.type,
          sortOrder: account.sortOrder,
        })
        .returning({ id: netWorthAccounts.id })
        .get()!;
      ids.set(account.name.trim().toLowerCase(), row.id);
    }
    for (const snapshot of data.snapshots) {
      const inserted = tx
        .insert(netWorthSnapshots)
        .values({ date: snapshot.date })
        .returning({ id: netWorthSnapshots.id })
        .get()!;
      for (const balance of snapshot.balances) {
        const accountId = ids.get(balance.accountName.trim().toLowerCase());
        if (accountId == null) continue;
        tx.insert(netWorthBalances)
          .values({
            snapshotId: inserted.id,
            accountId,
            amount: balance.amount,
          })
          .run();
      }
    }
  });
}

export function prefillSnapshotBalances(snapshot?: NetWorthSnapshotView | null) {
  const previous = new Map(
    (snapshot?.balances ?? []).map((line) => [line.accountId, line.amount]),
  );
  return listNetWorthAccounts(true)
    .filter((account) => !account.archived || previous.has(account.id))
    .map((account) => ({
      account,
      amount: entryAmountFromStorage(
        account.type,
        previous.get(account.id) ?? 0,
      ),
    }));
}
