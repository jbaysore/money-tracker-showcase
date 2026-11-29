import { asc, eq, inArray, sql } from "drizzle-orm";
import { getDb } from "@/lib/db";
import {
  personalDebtCases,
  personalDebtPayments,
  transactions,
  type EntryType,
} from "@/lib/db/schema";
import { formatAmount } from "@/lib/validation";

export type PersonalDebtStatus =
  | "outstanding"
  | "partial"
  | "settled"
  | "overpaid"
  | "forgiven";

export type PersonalDebtCaseInput = {
  creditor: string;
  description?: string;
  originalAmount: string;
  dueDate?: string;
  notes?: string;
};

export type PersonalDebtPaymentSelection =
  | { caseId: number; amount: string }
  | null;

export type PersonalDebtCaseSummary = {
  id: number;
  creditor: string;
  description: string;
  originalAmount: number;
  dueDate: string | null;
  notes: string;
  forgivenAt: string | null;
  createdAt: string;
  updatedAt: string;
  repaid: number;
  balance: number;
  status: PersonalDebtStatus;
  paymentCount: number;
  oldestPaymentDate: string | null;
};

export type TransactionDebtPaymentView = {
  transactionId: number;
  paymentId: number;
  caseId: number;
  creditor: string;
  caseDescription: string;
  amount: string;
};

export type PersonalDebtCaseDetail = PersonalDebtCaseSummary & {
  payments: Array<
    TransactionDebtPaymentView & {
      date: string;
      transactionDescription: string;
      category: string;
      bucket: string;
      entryType: EntryType;
      transactionAmount: string;
    }
  >;
};

function cleanText(value: string | undefined, label: string, max: number) {
  const cleaned = (value ?? "").trim();
  if (cleaned.length > max) {
    throw new Error(`${label} must be ${max} characters or fewer.`);
  }
  return cleaned;
}

function cents(value: string | number) {
  const number = Number(value);
  if (!Number.isFinite(number)) throw new Error("Amount must be a number.");
  return Math.round(number * 100);
}

function positiveAmount(value: string, label: string) {
  const amount = value.trim();
  if (!/^\d+(\.\d{1,2})?$/.test(amount) || cents(amount) <= 0) {
    throw new Error(`${label} must be a positive amount.`);
  }
  return formatAmount(amount);
}

function validateCaseInput(raw: PersonalDebtCaseInput) {
  const creditor = cleanText(raw.creditor, "Person or creditor", 120);
  if (!creditor) throw new Error("Person or creditor is required.");
  const description = cleanText(raw.description, "Description", 240);
  const notes = cleanText(raw.notes, "Notes", 1000);
  const dueDate = cleanText(raw.dueDate, "Due date", 10) || null;
  if (dueDate && !/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) {
    throw new Error("Due date must be a valid date.");
  }
  return {
    creditor,
    description,
    originalAmount: positiveAmount(raw.originalAmount, "Original amount"),
    notes,
    dueDate,
  };
}

function statusFor(
  originalCents: number,
  repaidCents: number,
  forgivenAt: string | null,
): PersonalDebtStatus {
  if (forgivenAt) return "forgiven";
  const balance = originalCents - repaidCents;
  if (balance < 0) return "overpaid";
  if (balance === 0) return "settled";
  if (repaidCents > 0) return "partial";
  return "outstanding";
}

function summarizeCase(row: typeof personalDebtCases.$inferSelect) {
  const stats = getDb()
    .select({
      repaid: sql<number>`coalesce(sum(cast(${personalDebtPayments.amount} as real)), 0)`,
      paymentCount: sql<number>`count(${personalDebtPayments.id})`,
      oldestPaymentDate: sql<string | null>`min(${transactions.date})`,
    })
    .from(personalDebtPayments)
    .leftJoin(
      transactions,
      eq(transactions.id, personalDebtPayments.transactionId),
    )
    .where(eq(personalDebtPayments.caseId, row.id))
    .get();
  const originalAmount = Number(row.originalAmount);
  const repaid = Number(stats?.repaid ?? 0);
  return {
    ...row,
    originalAmount,
    repaid,
    balance: originalAmount - repaid,
    status: statusFor(cents(originalAmount), cents(repaid), row.forgivenAt),
    paymentCount: Number(stats?.paymentCount ?? 0),
    oldestPaymentDate: stats?.oldestPaymentDate ?? null,
  } satisfies PersonalDebtCaseSummary;
}

export function listPersonalDebtCases(): PersonalDebtCaseSummary[] {
  return getDb()
    .select()
    .from(personalDebtCases)
    .orderBy(asc(personalDebtCases.creditor), asc(personalDebtCases.id))
    .all()
    .map(summarizeCase);
}

export function listPersonalDebtCaseOptions(includeForgiven = false) {
  return listPersonalDebtCases().filter(
    (item) => includeForgiven || item.status !== "forgiven",
  );
}

export function createPersonalDebtCase(raw: PersonalDebtCaseInput) {
  return getDb()
    .insert(personalDebtCases)
    .values(validateCaseInput(raw))
    .returning()
    .get();
}

export function updatePersonalDebtCase(
  id: number,
  raw: PersonalDebtCaseInput,
) {
  return (
    getDb()
      .update(personalDebtCases)
      .set({ ...validateCaseInput(raw), updatedAt: sql`(datetime('now'))` })
      .where(eq(personalDebtCases.id, id))
      .returning()
      .get() ?? null
  );
}

export function setPersonalDebtForgiven(id: number, forgiven: boolean) {
  return (
    getDb()
      .update(personalDebtCases)
      .set({
        forgivenAt: forgiven ? sql`(datetime('now'))` : null,
        updatedAt: sql`(datetime('now'))`,
      })
      .where(eq(personalDebtCases.id, id))
      .returning()
      .get() ?? null
  );
}

export function deleteEmptyPersonalDebtCase(id: number) {
  const payment = getDb()
    .select({ id: personalDebtPayments.id })
    .from(personalDebtPayments)
    .where(eq(personalDebtPayments.caseId, id))
    .get();
  if (payment) {
    throw new Error("Remove or move the linked repayments before deleting this debt.");
  }
  return (
    getDb()
      .delete(personalDebtCases)
      .where(eq(personalDebtCases.id, id))
      .returning()
      .get() ?? null
  );
}

export function getPersonalDebtCase(id: number): PersonalDebtCaseDetail | null {
  const row = getDb()
    .select()
    .from(personalDebtCases)
    .where(eq(personalDebtCases.id, id))
    .get();
  if (!row) return null;
  const summary = summarizeCase(row);
  const payments = getDb()
    .select({
      transactionId: personalDebtPayments.transactionId,
      paymentId: personalDebtPayments.id,
      caseId: personalDebtPayments.caseId,
      creditor: personalDebtCases.creditor,
      caseDescription: personalDebtCases.description,
      amount: personalDebtPayments.amount,
      date: transactions.date,
      transactionDescription: transactions.description,
      category: transactions.category,
      bucket: transactions.bucket,
      entryType: transactions.entryType,
      transactionAmount: transactions.amount,
    })
    .from(personalDebtPayments)
    .innerJoin(
      personalDebtCases,
      eq(personalDebtCases.id, personalDebtPayments.caseId),
    )
    .innerJoin(
      transactions,
      eq(transactions.id, personalDebtPayments.transactionId),
    )
    .where(eq(personalDebtPayments.caseId, id))
    .orderBy(asc(transactions.date), asc(transactions.id))
    .all();
  return { ...summary, payments };
}

export function listTransactionDebtPayments(transactionIds?: number[]) {
  if (transactionIds && transactionIds.length === 0) return [];
  return getDb()
    .select({
      transactionId: personalDebtPayments.transactionId,
      paymentId: personalDebtPayments.id,
      caseId: personalDebtPayments.caseId,
      creditor: personalDebtCases.creditor,
      caseDescription: personalDebtCases.description,
      amount: personalDebtPayments.amount,
    })
    .from(personalDebtPayments)
    .innerJoin(
      personalDebtCases,
      eq(personalDebtCases.id, personalDebtPayments.caseId),
    )
    .where(
      transactionIds
        ? inArray(personalDebtPayments.transactionId, transactionIds)
        : undefined,
    )
    .all();
}

export function getTransactionDebtPayment(transactionId: number) {
  return (
    listTransactionDebtPayments([transactionId])[0] ?? null
  );
}

export function debtPaymentSelectionFromFormData(
  formData: FormData,
  entryType: EntryType,
): PersonalDebtPaymentSelection {
  if (String(formData.get("debtPaymentMode") ?? "none") === "none") return null;
  if (entryType !== "spending") {
    throw new Error("Only spending transactions can be debt repayments.");
  }
  const caseId = Number(formData.get("debtCaseId"));
  if (!Number.isInteger(caseId) || caseId < 1) {
    throw new Error("Choose a personal debt.");
  }
  return {
    caseId,
    amount: String(formData.get("debtPaymentAmount") ?? ""),
  };
}

export function setTransactionDebtPayment(
  transactionId: number,
  selection: PersonalDebtPaymentSelection,
) {
  const db = getDb();
  return db.transaction((tx) => {
    const existing = tx
      .select()
      .from(personalDebtPayments)
      .where(eq(personalDebtPayments.transactionId, transactionId))
      .get();
    if (!selection) {
      if (existing) {
        tx.delete(personalDebtPayments)
          .where(eq(personalDebtPayments.id, existing.id))
          .run();
        tx.update(personalDebtCases)
          .set({ updatedAt: sql`(datetime('now'))` })
          .where(eq(personalDebtCases.id, existing.caseId))
          .run();
      }
      return null;
    }
    const transaction = tx
      .select()
      .from(transactions)
      .where(eq(transactions.id, transactionId))
      .get();
    if (!transaction) throw new Error("Transaction not found.");
    if (transaction.entryType !== "spending") {
      throw new Error("Only spending transactions can be debt repayments.");
    }
    const debt = tx
      .select()
      .from(personalDebtCases)
      .where(eq(personalDebtCases.id, selection.caseId))
      .get();
    if (!debt) throw new Error("Personal debt not found.");
    if (debt.forgivenAt && existing?.caseId !== selection.caseId) {
      throw new Error("Reopen this debt before adding a repayment.");
    }
    const amount = positiveAmount(selection.amount, "Repayment amount");
    if (cents(amount) > cents(transaction.amount)) {
      throw new Error("Repayment amount cannot exceed the transaction amount.");
    }
    const saved = tx
      .insert(personalDebtPayments)
      .values({ caseId: selection.caseId, transactionId, amount })
      .onConflictDoUpdate({
        target: personalDebtPayments.transactionId,
        set: {
          caseId: selection.caseId,
          amount,
          updatedAt: sql`(datetime('now'))`,
        },
      })
      .returning()
      .get();
    const affected = new Set([selection.caseId, existing?.caseId].filter(Boolean));
    for (const caseId of affected) {
      tx.update(personalDebtCases)
        .set({ updatedAt: sql`(datetime('now'))` })
        .where(eq(personalDebtCases.id, Number(caseId)))
        .run();
    }
    return saved;
  });
}
