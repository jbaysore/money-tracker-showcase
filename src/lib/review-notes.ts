import { desc, eq, sql } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { reviewNotes, transactions } from "@/lib/db/schema";

export type ReviewNoteInput = {
  title?: string;
  details?: string;
  reviewDate?: string | null;
  transactionId?: string | number | null;
};

export type ReviewNoteStatus = "open" | "overdue" | "completed";

export type ReviewNoteSummary = {
  id: number;
  title: string;
  details: string;
  reviewDate: string | null;
  transactionId: number | null;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
  status: ReviewNoteStatus;
  transaction: {
    id: number;
    date: string;
    description: string;
    category: string;
    entryType: "income" | "spending";
    amount: string;
  } | null;
};

export type ReviewNoteTransactionOption = NonNullable<
  ReviewNoteSummary["transaction"]
>;

function cleanText(value: string | undefined, label: string, max: number) {
  const cleaned = String(value ?? "").trim();
  if (cleaned.length > max) throw new Error(`${label} must be ${max} characters or fewer.`);
  return cleaned;
}

function cleanReviewDate(value: string | null | undefined) {
  const cleaned = String(value ?? "").trim();
  if (!cleaned) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(cleaned)) {
    throw new Error("Review date must be a valid date.");
  }
  const [year, month, day] = cleaned.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    throw new Error("Review date must be a valid date.");
  }
  return cleaned;
}

function cleanTransactionId(value: string | number | null | undefined) {
  if (value == null || String(value).trim() === "") return null;
  const id = Number(value);
  if (!Number.isInteger(id) || id < 1) throw new Error("Invalid linked transaction.");
  const transaction = getDb()
    .select({ id: transactions.id })
    .from(transactions)
    .where(eq(transactions.id, id))
    .get();
  if (!transaction) throw new Error("The linked transaction no longer exists.");
  return id;
}

function validateInput(raw: ReviewNoteInput) {
  const title = cleanText(raw.title, "Title", 160);
  if (!title) throw new Error("Title is required.");
  return {
    title,
    details: cleanText(raw.details, "Details", 2000),
    reviewDate: cleanReviewDate(raw.reviewDate),
    transactionId: cleanTransactionId(raw.transactionId),
  };
}

function statusFor(
  completedAt: string | null,
  reviewDate: string | null,
  today: string,
): ReviewNoteStatus {
  if (completedAt) return "completed";
  if (reviewDate && reviewDate < today) return "overdue";
  return "open";
}

export function listReviewNotes(today: string): ReviewNoteSummary[] {
  const rows = getDb()
    .select({
      id: reviewNotes.id,
      title: reviewNotes.title,
      details: reviewNotes.details,
      reviewDate: reviewNotes.reviewDate,
      transactionId: reviewNotes.transactionId,
      completedAt: reviewNotes.completedAt,
      createdAt: reviewNotes.createdAt,
      updatedAt: reviewNotes.updatedAt,
      transactionDate: transactions.date,
      transactionDescription: transactions.description,
      transactionCategory: transactions.category,
      transactionEntryType: transactions.entryType,
      transactionAmount: transactions.amount,
    })
    .from(reviewNotes)
    .leftJoin(transactions, eq(transactions.id, reviewNotes.transactionId))
    .all();

  return rows
    .map((row) => ({
      id: row.id,
      title: row.title,
      details: row.details,
      reviewDate: row.reviewDate,
      transactionId: row.transactionId,
      completedAt: row.completedAt,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      status: statusFor(row.completedAt, row.reviewDate, today),
      transaction:
        row.transactionId != null && row.transactionDate != null
          ? {
              id: row.transactionId,
              date: row.transactionDate,
              description: row.transactionDescription ?? "",
              category: row.transactionCategory ?? "",
              entryType: row.transactionEntryType!,
              amount: row.transactionAmount ?? "0",
            }
          : null,
    }))
    .sort((a, b) => {
      if (a.completedAt !== null && b.completedAt === null) return 1;
      if (a.completedAt === null && b.completedAt !== null) return -1;
      if (a.completedAt && b.completedAt) return b.completedAt.localeCompare(a.completedAt);
      if (a.reviewDate && b.reviewDate) return a.reviewDate.localeCompare(b.reviewDate);
      if (a.reviewDate) return -1;
      if (b.reviewDate) return 1;
      return b.createdAt.localeCompare(a.createdAt);
    });
}

export function listReviewNoteTransactionOptions(
  limit = 150,
): ReviewNoteTransactionOption[] {
  return getDb()
    .select({
      id: transactions.id,
      date: transactions.date,
      description: transactions.description,
      category: transactions.category,
      entryType: transactions.entryType,
      amount: transactions.amount,
    })
    .from(transactions)
    .orderBy(desc(transactions.date), desc(transactions.id))
    .limit(limit)
    .all();
}

export function createReviewNote(raw: ReviewNoteInput) {
  return getDb().insert(reviewNotes).values(validateInput(raw)).returning().get();
}

export function updateReviewNote(id: number, raw: ReviewNoteInput) {
  return (
    getDb()
      .update(reviewNotes)
      .set({ ...validateInput(raw), updatedAt: sql`(datetime('now'))` })
      .where(eq(reviewNotes.id, id))
      .returning()
      .get() ?? null
  );
}

export function setReviewNoteCompleted(id: number, completed: boolean) {
  return (
    getDb()
      .update(reviewNotes)
      .set({
        completedAt: completed ? sql`(datetime('now'))` : null,
        updatedAt: sql`(datetime('now'))`,
      })
      .where(eq(reviewNotes.id, id))
      .returning()
      .get() ?? null
  );
}

export function deleteReviewNote(id: number) {
  return (
    getDb().delete(reviewNotes).where(eq(reviewNotes.id, id)).returning().get() ??
    null
  );
}

export function reviewNoteCounts(today: string) {
  const notes = listReviewNotes(today);
  return {
    open: notes.filter((note) => note.status !== "completed").length,
    overdue: notes.filter((note) => note.status === "overdue").length,
  };
}
