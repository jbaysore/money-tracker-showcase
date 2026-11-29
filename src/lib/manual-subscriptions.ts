import { and, desc, eq, gte, inArray, like, or } from "drizzle-orm";
import { getDb } from "@/lib/db";
import {
  manualSubscriptions,
  manualSubscriptionTransactions,
  transactions,
} from "@/lib/db/schema";
import { cadenceOptions, type RecurringCadence } from "@/lib/recurring-detection";
import {
  manualSubscriptionToReviewed,
  type LinkedCharge,
  type ManualSubscriptionRecord,
} from "@/lib/subscription-decisions";

function cleanText(value: unknown, label: string, max: number) {
  const cleaned = String(value ?? "").trim();
  if (cleaned.length > max) {
    throw new Error(`${label} must be ${max} characters or fewer.`);
  }
  return cleaned;
}

function cleanDate(value: unknown, label: string) {
  const raw = String(value ?? "").trim();
  if (!raw) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    throw new Error(`${label} must be a valid date.`);
  }
  return raw;
}

function cleanCadence(value: unknown): RecurringCadence {
  const raw = String(value ?? "").trim();
  const allowed = cadenceOptions().map((option) => option.key);
  if (!allowed.includes(raw as RecurringCadence)) {
    throw new Error("Choose a cadence.");
  }
  return raw as RecurringCadence;
}

function cleanAmount(value: unknown) {
  const raw = String(value ?? "").trim();
  if (!raw) return null;
  if (!/^\d+(\.\d{1,2})?$/.test(raw) || Number(raw) <= 0) {
    throw new Error("Charge must be a positive amount.");
  }
  return raw;
}

/**
 * Validates the linked charges. At least one is required: a manual entry is
 * meant to name a subscription the history already contains, not to assert one
 * with no evidence at all. Only spending rows qualify.
 */
function cleanTransactionIds(values: unknown[]) {
  const ids = [
    ...new Set(
      values
        .map((value) => Number(String(value ?? "").trim()))
        .filter((id) => Number.isInteger(id) && id > 0),
    ),
  ];
  if (ids.length === 0) {
    throw new Error("Select at least one charge for this subscription.");
  }
  const found = getDb()
    .select({ id: transactions.id, entryType: transactions.entryType })
    .from(transactions)
    .where(inArray(transactions.id, ids))
    .all();
  if (found.length !== ids.length) {
    throw new Error("One of the selected transactions no longer exists.");
  }
  if (found.some((row) => row.entryType !== "spending")) {
    throw new Error("Only spending transactions can be subscription charges.");
  }
  return ids;
}

export type ManualSubscriptionInput = {
  name?: unknown;
  cadence?: unknown;
  startDate?: unknown;
  endDate?: unknown;
  active?: unknown;
  typicalAmount?: unknown;
  notes?: unknown;
  transactionIds?: unknown[];
};

function validate(raw: ManualSubscriptionInput) {
  const name = cleanText(raw.name, "Name", 120);
  if (!name) throw new Error("Name is required.");
  const active = String(raw.active ?? "") !== "past";
  const startDate = cleanDate(raw.startDate, "Start date");
  const endDate = active ? null : cleanDate(raw.endDate, "End date");
  if (startDate && endDate && endDate < startDate) {
    throw new Error("End date cannot be before the start date.");
  }
  return {
    values: {
      name,
      cadence: cleanCadence(raw.cadence),
      startDate,
      endDate,
      active,
      typicalAmount: cleanAmount(raw.typicalAmount),
      notes: cleanText(raw.notes, "Notes", 1000),
    },
    transactionIds: cleanTransactionIds(raw.transactionIds ?? []),
  };
}

function replaceLinks(subscriptionId: number, transactionIds: number[]) {
  const db = getDb();
  db.delete(manualSubscriptionTransactions)
    .where(eq(manualSubscriptionTransactions.subscriptionId, subscriptionId))
    .run();
  for (const transactionId of transactionIds) {
    db.insert(manualSubscriptionTransactions)
      .values({ subscriptionId, transactionId })
      .run();
  }
}

export function createManualSubscription(raw: ManualSubscriptionInput) {
  const { values, transactionIds } = validate(raw);
  const created = getDb()
    .insert(manualSubscriptions)
    .values(values)
    .returning()
    .get();
  replaceLinks(created.id, transactionIds);
  return created;
}

export function updateManualSubscription(id: number, raw: ManualSubscriptionInput) {
  const { values, transactionIds } = validate(raw);
  const updated = getDb()
    .update(manualSubscriptions)
    .set({
      ...values,
      updatedAt: new Date().toISOString().slice(0, 19).replace("T", " "),
    })
    .where(eq(manualSubscriptions.id, id))
    .returning()
    .get();
  if (!updated) throw new Error("That subscription no longer exists.");
  replaceLinks(id, transactionIds);
  return updated;
}

export function deleteManualSubscription(id: number) {
  getDb().delete(manualSubscriptions).where(eq(manualSubscriptions.id, id)).run();
}

export function listManualSubscriptions(): ManualSubscriptionRecord[] {
  const db = getDb();
  const rows = db.select().from(manualSubscriptions).all();
  if (rows.length === 0) return [];

  const links = db
    .select({
      subscriptionId: manualSubscriptionTransactions.subscriptionId,
      id: transactions.id,
      date: transactions.date,
      description: transactions.description,
      category: transactions.category,
      bucket: transactions.bucket,
      amount: transactions.amount,
    })
    .from(manualSubscriptionTransactions)
    .innerJoin(
      transactions,
      eq(manualSubscriptionTransactions.transactionId, transactions.id),
    )
    .all();

  const chargesBySubscription = new Map<number, LinkedCharge[]>();
  for (const link of links) {
    const list = chargesBySubscription.get(link.subscriptionId) ?? [];
    list.push({
      id: link.id,
      date: link.date,
      description: link.description,
      category: link.category,
      bucket: link.bucket,
      amount: Number(link.amount),
    });
    chargesBySubscription.set(link.subscriptionId, list);
  }

  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    cadence: row.cadence as RecurringCadence,
    startDate: row.startDate,
    endDate: row.endDate,
    active: row.active,
    typicalAmount: row.typicalAmount == null ? null : Number(row.typicalAmount),
    notes: row.notes,
    charges: chargesBySubscription.get(row.id) ?? [],
  }));
}

export function listManualSubscriptionsAsReviewed() {
  return listManualSubscriptions().map(manualSubscriptionToReviewed);
}

/**
 * Candidate charges for the picker: spending only, on or after the declared
 * start date, newest first. Future charges cannot be linked because they do
 * not exist yet — the list is necessarily historical.
 */
export function listSubscriptionChargeOptions({
  from,
  search,
  limit = 200,
}: {
  from?: string;
  search?: string;
  limit?: number;
}): LinkedCharge[] {
  const clauses = [eq(transactions.entryType, "spending")];
  if (from && /^\d{4}-\d{2}-\d{2}$/.test(from)) {
    clauses.push(gte(transactions.date, from));
  }
  const term = String(search ?? "").trim();
  if (term) {
    const pattern = `%${term}%`;
    const match = or(
      like(transactions.description, pattern),
      like(transactions.category, pattern),
      like(transactions.amount, pattern),
    );
    if (match) clauses.push(match);
  }

  return getDb()
    .select({
      id: transactions.id,
      date: transactions.date,
      description: transactions.description,
      category: transactions.category,
      bucket: transactions.bucket,
      amount: transactions.amount,
    })
    .from(transactions)
    .where(and(...clauses))
    .orderBy(desc(transactions.date), desc(transactions.id))
    .limit(Math.min(Math.max(limit, 1), 500))
    .all()
    .map((row) => ({ ...row, amount: Number(row.amount) }));
}
