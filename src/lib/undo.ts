import { and, desc, eq, gt, isNull, lt, sql } from "drizzle-orm";
import { getDb } from "@/lib/db";
import {
  appSettings,
  contexts,
  personalDebtCases,
  personalDebtPayments,
  reimbursementAllocations,
  reimbursementCases,
  transactionContexts,
  transactions,
  undoOperations,
  type ReimbursementAllocation,
  type PersonalDebtPayment,
  type Transaction,
  type TransactionContext,
} from "@/lib/db/schema";

export type UndoKind =
  | "delete"
  | "bulk-delete"
  | "bulk-update"
  | "context-update"
  | "category-context-cleanup"
  | "import-replace";

type RowsPayload = {
  transactions: Transaction[];
  allocations: ReimbursementAllocation[];
  contextLinks?: TransactionContext[];
  debtPayments?: PersonalDebtPayment[];
};
type BulkUpdatePayload = {
  before: { id: number; category: string; bucket: string; reviewed: boolean }[];
};
type ContextUpdatePayload = {
  before: { id: number; contextIds: number[] }[];
};
type CategoryContextCleanupPayload = {
  before: {
    id: number;
    category: string;
    bucket: string;
    reviewed: boolean;
    contextIds: number[];
  }[];
};

const RETENTION_KEY = "undo_retention_hours";
export const DEFAULT_RETENTION_HOURS = 24;
export const RETENTION_OPTIONS = [6, 24, 48, 168, 720]; // 6h, 1d, 2d, 7d, 30d

export function getRetentionHours(): number {
  const row = getDb()
    .select({ value: appSettings.value })
    .from(appSettings)
    .where(eq(appSettings.key, RETENTION_KEY))
    .get();
  const n = row ? Number(row.value) : NaN;
  return Number.isFinite(n) && n > 0 ? n : DEFAULT_RETENTION_HOURS;
}

export function setRetentionHours(hours: number): number {
  const value = Math.max(1, Math.min(24 * 90, Math.floor(hours)));
  getDb()
    .insert(appSettings)
    .values({ key: RETENTION_KEY, value: String(value) })
    .onConflictDoUpdate({
      target: appSettings.key,
      set: { value: String(value) },
    })
    .run();
  return value;
}

function cutoffModifier() {
  return `-${getRetentionHours()} hours`;
}

export function purgeExpired() {
  getDb()
    .delete(undoOperations)
    .where(
      lt(undoOperations.createdAt, sql`datetime('now', ${cutoffModifier()})`),
    )
    .run();
}

export function recordUndo(
  kind: UndoKind,
  label: string,
  itemCount: number,
  payload: unknown,
) {
  getDb()
    .insert(undoOperations)
    .values({ kind, label, itemCount, payload: JSON.stringify(payload) })
    .run();
  purgeExpired();
}

export type RecoverableOp = {
  id: number;
  kind: UndoKind;
  label: string;
  itemCount: number;
  createdAt: string;
};

export function listRecoverable(): RecoverableOp[] {
  purgeExpired();
  return getDb()
    .select({
      id: undoOperations.id,
      kind: undoOperations.kind,
      label: undoOperations.label,
      itemCount: undoOperations.itemCount,
      createdAt: undoOperations.createdAt,
    })
    .from(undoOperations)
    .where(
      and(
        isNull(undoOperations.undoneAt),
        gt(undoOperations.createdAt, sql`datetime('now', ${cutoffModifier()})`),
      ),
    )
    .orderBy(desc(undoOperations.id))
    .all() as RecoverableOp[];
}

/** Re-apply the captured snapshot for one operation, then mark it restored. */
export function restoreUndo(id: number) {
  const db = getDb();
  return db.transaction((tx) => {
    const op = tx
      .select()
      .from(undoOperations)
      .where(eq(undoOperations.id, id))
      .get();
    if (!op) throw new Error("This item is no longer available.");
    if (op.undoneAt) throw new Error("This item was already restored.");

    const payload = JSON.parse(op.payload) as unknown;
    let restored = 0;

    if (op.kind === "delete" || op.kind === "bulk-delete") {
      const { transactions: txns, allocations, contextLinks = [], debtPayments = [] } =
        payload as RowsPayload;
      for (const row of txns) {
        const exists = tx
          .select({ id: transactions.id })
          .from(transactions)
          .where(eq(transactions.id, row.id))
          .get();
        if (!exists) {
          tx.insert(transactions).values(row).run();
          restored += 1;
        }
      }
      for (const alloc of allocations) {
        const txnExists = tx
          .select({ id: transactions.id })
          .from(transactions)
          .where(eq(transactions.id, alloc.transactionId))
          .get();
        const caseExists = tx
          .select({ id: reimbursementCases.id })
          .from(reimbursementCases)
          .where(eq(reimbursementCases.id, alloc.caseId))
          .get();
        const dup = tx
          .select({ id: reimbursementAllocations.id })
          .from(reimbursementAllocations)
          .where(eq(reimbursementAllocations.transactionId, alloc.transactionId))
          .get();
        if (txnExists && caseExists && !dup) {
          tx.insert(reimbursementAllocations).values(alloc).run();
        }
      }
      for (const link of contextLinks) {
        const transactionExists = tx
          .select({ id: transactions.id })
          .from(transactions)
          .where(eq(transactions.id, link.transactionId))
          .get();
        const contextExists = tx
          .select({ id: contexts.id })
          .from(contexts)
          .where(eq(contexts.id, link.contextId))
          .get();
        if (transactionExists && contextExists) {
          tx.insert(transactionContexts).values(link).onConflictDoNothing().run();
        }
      }
      for (const payment of debtPayments) {
        const transactionExists = tx
          .select({ id: transactions.id })
          .from(transactions)
          .where(eq(transactions.id, payment.transactionId))
          .get();
        const caseExists = tx
          .select({ id: personalDebtCases.id })
          .from(personalDebtCases)
          .where(eq(personalDebtCases.id, payment.caseId))
          .get();
        if (transactionExists && caseExists) {
          tx.insert(personalDebtPayments).values(payment).onConflictDoNothing().run();
        }
      }
    } else if (op.kind === "bulk-update") {
      const { before } = payload as BulkUpdatePayload;
      for (const b of before) {
        const result = tx
          .update(transactions)
          .set({
            category: b.category,
            bucket: b.bucket,
            reviewed: b.reviewed,
            updatedAt: sql`(datetime('now'))`,
          })
          .where(eq(transactions.id, b.id))
          .run();
        restored += result.changes;
      }
    } else if (op.kind === "context-update") {
      const { before } = payload as ContextUpdatePayload;
      for (const row of before) {
        const transactionExists = tx
          .select({ id: transactions.id })
          .from(transactions)
          .where(eq(transactions.id, row.id))
          .get();
        if (!transactionExists) continue;
        tx.delete(transactionContexts)
          .where(eq(transactionContexts.transactionId, row.id))
          .run();
        for (const contextId of row.contextIds) {
          const contextExists = tx
            .select({ id: contexts.id })
            .from(contexts)
            .where(eq(contexts.id, contextId))
            .get();
          if (contextExists) {
            tx.insert(transactionContexts)
              .values({ transactionId: row.id, contextId })
              .onConflictDoNothing()
              .run();
          }
        }
        restored += 1;
      }
    } else if (op.kind === "category-context-cleanup") {
      const { before } = payload as CategoryContextCleanupPayload;
      for (const row of before) {
        const result = tx
          .update(transactions)
          .set({
            category: row.category,
            bucket: row.bucket,
            reviewed: row.reviewed,
            updatedAt: sql`(datetime('now'))`,
          })
          .where(eq(transactions.id, row.id))
          .run();
        if (result.changes === 0) continue;
        tx.delete(transactionContexts)
          .where(eq(transactionContexts.transactionId, row.id))
          .run();
        for (const contextId of row.contextIds) {
          const contextExists = tx
            .select({ id: contexts.id })
            .from(contexts)
            .where(eq(contexts.id, contextId))
            .get();
          if (contextExists) {
            tx.insert(transactionContexts)
              .values({ transactionId: row.id, contextId })
              .onConflictDoNothing()
              .run();
          }
        }
        restored += 1;
      }
    } else if (op.kind === "import-replace") {
      const { transactions: txns, allocations, contextLinks = [], debtPayments = [] } =
        payload as RowsPayload;
      // Undoing a replace-all replaces the current data with the snapshot.
      tx.delete(transactions).run();
      const chunk = 100;
      for (let i = 0; i < txns.length; i += chunk) {
        const slice = txns.slice(i, i + chunk);
        if (slice.length > 0) tx.insert(transactions).values(slice).run();
      }
      for (const alloc of allocations) {
        const caseExists = tx
          .select({ id: reimbursementCases.id })
          .from(reimbursementCases)
          .where(eq(reimbursementCases.id, alloc.caseId))
          .get();
        if (caseExists) tx.insert(reimbursementAllocations).values(alloc).run();
      }
      for (const link of contextLinks) {
        const contextExists = tx
          .select({ id: contexts.id })
          .from(contexts)
          .where(eq(contexts.id, link.contextId))
          .get();
        if (contextExists) {
          tx.insert(transactionContexts).values(link).onConflictDoNothing().run();
        }
      }
      for (const payment of debtPayments) {
        const caseExists = tx
          .select({ id: personalDebtCases.id })
          .from(personalDebtCases)
          .where(eq(personalDebtCases.id, payment.caseId))
          .get();
        if (caseExists) {
          tx.insert(personalDebtPayments).values(payment).onConflictDoNothing().run();
        }
      }
      restored = txns.length;
    } else {
      throw new Error("Unknown operation.");
    }

    tx.update(undoOperations)
      .set({ undoneAt: sql`(datetime('now'))` })
      .where(eq(undoOperations.id, id))
      .run();

    return { restored, kind: op.kind as UndoKind };
  });
}
