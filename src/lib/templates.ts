import { asc, eq, sql } from "drizzle-orm";
import { getDb } from "@/lib/db";
import {
  templateContexts,
  transactionContexts,
  transactions,
  transactionTemplates,
} from "@/lib/db/schema";
import {
  formatAmount,
  templateInputSchema,
  type TemplateInput,
} from "@/lib/validation";
import { canonicalBucketMap } from "@/lib/transactions";
import { dueOccurrences, type Frequency } from "@/lib/template-schedule";
import { toISODate } from "@/lib/date-ranges";
import { listTemplateContexts, setTemplateContexts } from "@/lib/contexts";

export type TemplateWithDue = {
  id: number;
  name: string;
  description: string;
  category: string;
  bucket: string;
  entryType: "income" | "spending";
  amount: string;
  frequency: Frequency;
  anchorDate: string | null;
  lastPostedDate: string | null;
  dueDates: string[];
  contextIds: number[];
  contextNames: string[];
};

function normalizeAnchor(input: TemplateInput) {
  return input.frequency === "none" ? null : (input.anchorDate ?? null);
}

function withDue(
  row: typeof transactionTemplates.$inferSelect,
  today: string,
  contextRows: Array<{ id: number; name: string }>,
): TemplateWithDue {
  const frequency = row.frequency as Frequency;
  const dueDates =
    frequency !== "none" && row.anchorDate
      ? dueOccurrences({
          anchorDate: row.anchorDate,
          frequency,
          lastPostedDate: row.lastPostedDate,
          today,
        })
      : [];
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    category: row.category,
    bucket: row.bucket,
    entryType: row.entryType,
    amount: row.amount,
    frequency,
    anchorDate: row.anchorDate,
    lastPostedDate: row.lastPostedDate,
    dueDates,
    contextIds: contextRows.map((context) => context.id),
    contextNames: contextRows.map((context) => context.name),
  };
}

export function listTemplates(
  today: string = toISODate(new Date()),
): TemplateWithDue[] {
  const rows = getDb()
    .select()
    .from(transactionTemplates)
    .orderBy(asc(transactionTemplates.name))
    .all();
  const allContexts = listTemplateContexts(rows.map((row) => row.id));
  return rows.map((row) =>
    withDue(
      row,
      today,
      allContexts.filter((context) => context.templateId === row.id),
    ),
  );
}

export function getTemplate(id: number) {
  return (
    getDb()
      .select()
      .from(transactionTemplates)
      .where(eq(transactionTemplates.id, id))
      .get() ?? null
  );
}

export function countDueTemplates(
  today: string = toISODate(new Date()),
): number {
  return listTemplates(today).filter((t) => t.dueDates.length > 0).length;
}

export function createTemplate(raw: TemplateInput, contextIds: number[] = []) {
  const input = templateInputSchema.parse(raw);
  const created = getDb()
    .insert(transactionTemplates)
    .values({
      name: input.name,
      description: input.description,
      category: input.category,
      bucket: input.bucket,
      entryType: input.entryType,
      amount: formatAmount(input.amount),
      frequency: input.frequency,
      anchorDate: normalizeAnchor(input),
    })
    .returning()
    .get();
  setTemplateContexts(created.id, contextIds);
  return created;
}

export function updateTemplate(id: number, raw: TemplateInput, contextIds: number[] = []) {
  const input = templateInputSchema.parse(raw);
  const updated = (
    getDb()
      .update(transactionTemplates)
      .set({
        name: input.name,
        description: input.description,
        category: input.category,
        bucket: input.bucket,
        entryType: input.entryType,
        amount: formatAmount(input.amount),
        frequency: input.frequency,
        anchorDate: normalizeAnchor(input),
        updatedAt: sql`(datetime('now'))`,
      })
      .where(eq(transactionTemplates.id, id))
      .returning()
      .get() ?? null
  );
  if (updated) setTemplateContexts(id, contextIds);
  return updated;
}

export function deleteTemplate(id: number) {
  return (
    getDb()
      .delete(transactionTemplates)
      .where(eq(transactionTemplates.id, id))
      .returning()
      .get() ?? null
  );
}

/**
 * Post every due occurrence for a scheduled template as a real transaction and
 * advance `lastPostedDate`. Recomputes due dates server-side (today is
 * authoritative) so a stale client can't post the wrong set.
 */
export function postDueTemplate(
  id: number,
  today: string = toISODate(new Date()),
) {
  const db = getDb();
  return db.transaction((tx) => {
    const template = tx
      .select()
      .from(transactionTemplates)
      .where(eq(transactionTemplates.id, id))
      .get();
    if (!template) throw new Error("Template not found.");
    const frequency = template.frequency as Frequency;
    if (frequency === "none" || !template.anchorDate) {
      throw new Error("This template has no schedule.");
    }
    const due = dueOccurrences({
      anchorDate: template.anchorDate,
      frequency,
      lastPostedDate: template.lastPostedDate,
      today,
    });
    if (due.length === 0) throw new Error("Nothing is due for this template.");

    const canonical = canonicalBucketMap();
    const templateContextIds = tx
      .select({ contextId: templateContexts.contextId })
      .from(templateContexts)
      .where(eq(templateContexts.templateId, id))
      .all()
      .map((row) => row.contextId);
    const inserted = tx.insert(transactions)
      .values(
        due.map((date) => ({
          date,
          description: template.description,
          category: template.category,
          bucket: canonical.get(template.category) ?? template.bucket,
          entryType: template.entryType,
          amount: formatAmount(template.amount),
        })),
      )
      .returning({ id: transactions.id })
      .all();
    if (templateContextIds.length > 0) {
      tx.insert(transactionContexts)
        .values(
          inserted.flatMap((row) =>
            templateContextIds.map((contextId) => ({
              transactionId: row.id,
              contextId,
            })),
          ),
        )
        .run();
    }
    tx.update(transactionTemplates)
      .set({
        lastPostedDate: due[due.length - 1],
        updatedAt: sql`(datetime('now'))`,
      })
      .where(eq(transactionTemplates.id, id))
      .run();

    return { posted: due.length, lastDate: due[due.length - 1] };
  });
}
