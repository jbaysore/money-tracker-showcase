import { asc, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { getDb } from "@/lib/db";
import {
  reimbursementAllocations,
  reimbursementCases,
  transactions,
  type EntryType,
  type ReimbursementRole,
} from "@/lib/db/schema";
import { formatAmount } from "@/lib/validation";

export type ReimbursementStatus =
  | "outstanding"
  | "partial"
  | "settled"
  | "overpaid"
  | "written_off";

export type ReimbursementCaseInput = {
  person: string;
  description?: string;
  dueDate?: string;
  notes?: string;
};

export type ReimbursementSelection =
  | { role: ReimbursementRole; amount: string; caseId: number }
  | {
      role: "outlay";
      amount: string;
      newCase: ReimbursementCaseInput;
    }
  | null;

export type ReimbursementCaseSummary = {
  id: number;
  person: string;
  description: string;
  dueDate: string | null;
  notes: string;
  writtenOffAt: string | null;
  createdAt: string;
  updatedAt: string;
  outlay: number;
  repaid: number;
  balance: number;
  status: ReimbursementStatus;
  transactionCount: number;
  oldestTransactionDate: string | null;
};

export type TransactionReimbursementView = {
  transactionId: number;
  allocationId: number;
  caseId: number;
  person: string;
  caseDescription: string;
  role: ReimbursementRole;
  amount: string;
};

export type LegacyReimbursementCandidate = {
  id: number;
  date: string;
  description: string;
  category: string;
  bucket: string;
  entryType: EntryType;
  amount: string;
};

export function reimbursementSelectionFromFormData(
  formData: FormData,
  entryType: EntryType,
): ReimbursementSelection {
  const mode = String(formData.get("reimbursementMode") ?? "none");
  if (mode === "none") return null;
  const expectedRole = entryType === "spending" ? "outlay" : "repayment";
  if (mode !== expectedRole) {
    throw new Error("Reimbursement selection does not match the transaction type.");
  }
  const amount = String(formData.get("reimbursementAmount") ?? "");
  const caseValue = String(formData.get("reimbursementCaseId") ?? "");
  if (caseValue === "new" && expectedRole === "outlay") {
    return {
      role: "outlay",
      amount,
      newCase: {
        person: String(formData.get("reimbursementPerson") ?? ""),
        description: String(
          formData.get("reimbursementCaseDescription") ?? "",
        ),
        dueDate: String(formData.get("reimbursementDueDate") ?? ""),
        notes: String(formData.get("reimbursementNotes") ?? ""),
      },
    };
  }
  const caseId = Number(caseValue);
  if (!Number.isInteger(caseId) || caseId < 1) {
    throw new Error("Choose a reimbursement case.");
  }
  return { role: expectedRole, amount, caseId };
}

export type ReimbursementCaseDetail = ReimbursementCaseSummary & {
  allocations: Array<
    TransactionReimbursementView & {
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

function validateCaseInput(raw: ReimbursementCaseInput) {
  const person = cleanText(raw.person, "Person or label", 120);
  if (!person) throw new Error("Person or label is required.");
  const description = cleanText(raw.description, "Description", 240);
  const notes = cleanText(raw.notes, "Notes", 1000);
  const dueDate = cleanText(raw.dueDate, "Due date", 10) || null;
  if (dueDate && !/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) {
    throw new Error("Due date must be a valid date.");
  }
  return { person, description, notes, dueDate };
}

export function amountToCents(value: string | number) {
  const number = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(number)) throw new Error("Amount must be a number.");
  return Math.round(number * 100);
}

function statusFor(
  outlayCents: number,
  repaidCents: number,
  writtenOffAt: string | null,
): ReimbursementStatus {
  if (writtenOffAt) return "written_off";
  const balance = outlayCents - repaidCents;
  if (balance < 0) return "overpaid";
  if (balance === 0 && outlayCents > 0) return "settled";
  if (repaidCents > 0) return "partial";
  return "outstanding";
}

export function createReimbursementCase(raw: ReimbursementCaseInput) {
  const input = validateCaseInput(raw);
  return getDb()
    .insert(reimbursementCases)
    .values(input)
    .returning()
    .get();
}

export function updateReimbursementCase(
  id: number,
  raw: ReimbursementCaseInput,
) {
  const input = validateCaseInput(raw);
  return (
    getDb()
      .update(reimbursementCases)
      .set({ ...input, updatedAt: sql`(datetime('now'))` })
      .where(eq(reimbursementCases.id, id))
      .returning()
      .get() ?? null
  );
}

export function setReimbursementWrittenOff(id: number, writtenOff: boolean) {
  return (
    getDb()
      .update(reimbursementCases)
      .set({
        writtenOffAt: writtenOff ? sql`(datetime('now'))` : null,
        updatedAt: sql`(datetime('now'))`,
      })
      .where(eq(reimbursementCases.id, id))
      .returning()
      .get() ?? null
  );
}

export function deleteEmptyReimbursementCase(id: number) {
  const db = getDb();
  const allocation = db
    .select({ id: reimbursementAllocations.id })
    .from(reimbursementAllocations)
    .where(eq(reimbursementAllocations.caseId, id))
    .get();
  if (allocation) {
    throw new Error("Remove or move the linked transactions before deleting this case.");
  }
  return (
    db
      .delete(reimbursementCases)
      .where(eq(reimbursementCases.id, id))
      .returning()
      .get() ?? null
  );
}

export function listReimbursementCases(): ReimbursementCaseSummary[] {
  const db = getDb();
  const cases = db
    .select()
    .from(reimbursementCases)
    .orderBy(desc(reimbursementCases.updatedAt), desc(reimbursementCases.id))
    .all();
  const rows = db
    .select({
      caseId: reimbursementAllocations.caseId,
      role: reimbursementAllocations.role,
      amount: reimbursementAllocations.amount,
      date: transactions.date,
    })
    .from(reimbursementAllocations)
    .innerJoin(
      transactions,
      eq(reimbursementAllocations.transactionId, transactions.id),
    )
    .all();

  const aggregate = new Map<
    number,
    {
      outlayCents: number;
      repaidCents: number;
      transactionCount: number;
      oldestTransactionDate: string | null;
    }
  >();
  for (const row of rows) {
    const current = aggregate.get(row.caseId) ?? {
      outlayCents: 0,
      repaidCents: 0,
      transactionCount: 0,
      oldestTransactionDate: null,
    };
    const cents = amountToCents(row.amount);
    if (row.role === "outlay") current.outlayCents += cents;
    else current.repaidCents += cents;
    current.transactionCount += 1;
    if (!current.oldestTransactionDate || row.date < current.oldestTransactionDate) {
      current.oldestTransactionDate = row.date;
    }
    aggregate.set(row.caseId, current);
  }

  return cases.map((row) => {
    const totals = aggregate.get(row.id) ?? {
      outlayCents: 0,
      repaidCents: 0,
      transactionCount: 0,
      oldestTransactionDate: null,
    };
    return {
      ...row,
      outlay: totals.outlayCents / 100,
      repaid: totals.repaidCents / 100,
      balance: (totals.outlayCents - totals.repaidCents) / 100,
      status: statusFor(
        totals.outlayCents,
        totals.repaidCents,
        row.writtenOffAt,
      ),
      transactionCount: totals.transactionCount,
      oldestTransactionDate: totals.oldestTransactionDate,
    };
  });
}

export function listReimbursementCaseOptions(includeWrittenOff = false) {
  return listReimbursementCases()
    .filter((row) => includeWrittenOff || row.status !== "written_off")
    .sort((a, b) => a.person.localeCompare(b.person) || b.id - a.id)
    .map(({ id, person, description, balance, status }) => ({
      id,
      person,
      description,
      balance,
      status,
    }));
}

export function getReimbursementCase(
  id: number,
): ReimbursementCaseDetail | null {
  const summary = listReimbursementCases().find((row) => row.id === id);
  if (!summary) return null;
  const allocations = getDb()
    .select({
      transactionId: transactions.id,
      allocationId: reimbursementAllocations.id,
      caseId: reimbursementAllocations.caseId,
      person: reimbursementCases.person,
      caseDescription: reimbursementCases.description,
      role: reimbursementAllocations.role,
      amount: reimbursementAllocations.amount,
      date: transactions.date,
      transactionDescription: transactions.description,
      category: transactions.category,
      bucket: transactions.bucket,
      entryType: transactions.entryType,
      transactionAmount: transactions.amount,
    })
    .from(reimbursementAllocations)
    .innerJoin(
      reimbursementCases,
      eq(reimbursementAllocations.caseId, reimbursementCases.id),
    )
    .innerJoin(
      transactions,
      eq(reimbursementAllocations.transactionId, transactions.id),
    )
    .where(eq(reimbursementAllocations.caseId, id))
    .orderBy(desc(transactions.date), desc(transactions.id))
    .all();
  return { ...summary, allocations };
}

export function listTransactionReimbursements(
  transactionIds?: number[],
): TransactionReimbursementView[] {
  if (transactionIds && transactionIds.length === 0) return [];
  const rows = getDb()
    .select({
      transactionId: reimbursementAllocations.transactionId,
      allocationId: reimbursementAllocations.id,
      caseId: reimbursementAllocations.caseId,
      person: reimbursementCases.person,
      caseDescription: reimbursementCases.description,
      role: reimbursementAllocations.role,
      amount: reimbursementAllocations.amount,
    })
    .from(reimbursementAllocations)
    .innerJoin(
      reimbursementCases,
      eq(reimbursementAllocations.caseId, reimbursementCases.id),
    )
    .where(
      transactionIds
        ? inArray(reimbursementAllocations.transactionId, transactionIds)
        : undefined,
    )
    .all();
  return rows;
}

export function getTransactionReimbursement(transactionId: number) {
  return (
    listTransactionReimbursements([transactionId])[0] ?? null
  );
}

function validateSelection(
  selection: ReimbursementSelection,
  entryType: EntryType,
  transactionAmount: string,
) {
  if (!selection) return null;
  const expectedRole = entryType === "spending" ? "outlay" : "repayment";
  if (selection.role !== expectedRole) {
    throw new Error("Reimbursement role does not match the transaction type.");
  }
  const allocationCents = amountToCents(selection.amount);
  const transactionCents = amountToCents(transactionAmount);
  if (allocationCents <= 0) {
    throw new Error("Reimbursement amount must be greater than zero.");
  }
  if (allocationCents > transactionCents) {
    throw new Error("Reimbursement amount cannot exceed the transaction amount.");
  }
  return { ...selection, amount: formatAmount(allocationCents / 100) };
}

export function setTransactionReimbursement(
  transactionId: number,
  selection: ReimbursementSelection,
) {
  const db = getDb();
  return db.transaction((tx) => {
    const transaction = tx
      .select()
      .from(transactions)
      .where(eq(transactions.id, transactionId))
      .get();
    if (!transaction) throw new Error("Transaction not found.");
    const valid = validateSelection(
      selection,
      transaction.entryType,
      transaction.amount,
    );
    const existingAllocation = tx
      .select()
      .from(reimbursementAllocations)
      .where(eq(reimbursementAllocations.transactionId, transactionId))
      .get();
    tx.delete(reimbursementAllocations)
      .where(eq(reimbursementAllocations.transactionId, transactionId))
      .run();
    if (existingAllocation) {
      tx.update(reimbursementCases)
        .set({ updatedAt: sql`(datetime('now'))` })
        .where(eq(reimbursementCases.id, existingAllocation.caseId))
        .run();
    }
    if (!valid) return null;

    let caseId: number;
    if ("caseId" in valid) {
      const reimbursementCase = tx
        .select()
        .from(reimbursementCases)
        .where(eq(reimbursementCases.id, valid.caseId))
        .get();
      if (!reimbursementCase) throw new Error("Reimbursement case not found.");
      if (
        reimbursementCase.writtenOffAt &&
        existingAllocation?.caseId !== reimbursementCase.id
      ) {
        throw new Error("Reopen the reimbursement case before adding transactions.");
      }
      caseId = reimbursementCase.id;
    } else {
      const caseInput = validateCaseInput(valid.newCase);
      caseId = tx
        .insert(reimbursementCases)
        .values(caseInput)
        .returning({ id: reimbursementCases.id })
        .get().id;
    }

    const allocation = tx
      .insert(reimbursementAllocations)
      .values({
        caseId,
        transactionId,
        role: valid.role,
        amount: valid.amount,
      })
      .returning()
      .get();
    tx.update(reimbursementCases)
      .set({ updatedAt: sql`(datetime('now'))` })
      .where(eq(reimbursementCases.id, caseId))
      .run();
    return allocation;
  });
}

export function listLegacyReimbursementCandidates(): LegacyReimbursementCandidate[] {
  return getDb()
    .select({
      id: transactions.id,
      date: transactions.date,
      description: transactions.description,
      category: transactions.category,
      bucket: transactions.bucket,
      entryType: transactions.entryType,
      amount: transactions.amount,
    })
    .from(transactions)
    .leftJoin(
      reimbursementAllocations,
      eq(reimbursementAllocations.transactionId, transactions.id),
    )
    .where(
      sql`${isNull(reimbursementAllocations.id)} and lower(${transactions.category}) in ('loan', 'repayment')`,
    )
    .orderBy(asc(transactions.date), asc(transactions.id))
    .all();
}

export type AutomaticLegacyMigrationPreview = {
  candidateCount: number;
  migratableCount: number;
  unmatchedRepaymentCount: number;
  newCaseCount: number;
  existingCaseCount: number;
  proposals: Array<{
    key: string;
    label: string;
    destination: "new" | "existing";
    outlayDate: string | null;
    outlayAmount: number;
    repaymentCount: number;
    repaymentAmount: number;
    matchReasons: string[];
  }>;
};

type AutomaticWorkingCase = {
  key: string;
  destination: "new" | "existing";
  caseId?: number;
  label: string;
  description: string;
  startDate: string;
  matchText: string;
  remainingCents: number;
  outlay?: LegacyReimbursementCandidate;
  repayments: LegacyReimbursementCandidate[];
  matchReasons: Set<string>;
};

type AutomaticLegacyMigrationPlan = {
  candidates: LegacyReimbursementCandidate[];
  workingCases: AutomaticWorkingCase[];
  unmatchedRepayments: LegacyReimbursementCandidate[];
};

function normalizeLegacyDescription(value: string) {
  return value
    .toLocaleLowerCase()
    .replace(
      /\b(loan|repayment|repaid|reimbursement|reimbursed|payment|paid)\b/g,
      " ",
    )
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function buildAutomaticLegacyPlan(): AutomaticLegacyMigrationPlan {
  const candidates = listLegacyReimbursementCandidates();
  const outlays = candidates.filter((row) => row.entryType === "spending");
  const repayments = candidates.filter((row) => row.entryType === "income");
  const workingCases: AutomaticWorkingCase[] = [];

  for (const summary of listReimbursementCases()) {
    if (
      summary.balance <= 0 ||
      summary.status === "written_off" ||
      summary.status === "settled"
    ) {
      continue;
    }
    const detail = getReimbursementCase(summary.id);
    if (
      !detail?.allocations.some((allocation) =>
        ["loan", "repayment"].includes(allocation.category.toLocaleLowerCase()),
      )
    ) {
      continue;
    }
    workingCases.push({
      key: `existing-${summary.id}`,
      destination: "existing",
      caseId: summary.id,
      label: summary.person,
      description: summary.description,
      startDate:
        summary.oldestTransactionDate ?? summary.createdAt.slice(0, 10),
      matchText: normalizeLegacyDescription(
        `${summary.person} ${summary.description}`,
      ),
      remainingCents: amountToCents(summary.balance),
      repayments: [],
      matchReasons: new Set(),
    });
  }

  for (const outlay of outlays) {
    const label =
      outlay.description.trim().slice(0, 120) ||
      `Legacy reimbursement ${outlay.date}`;
    workingCases.push({
      key: `new-${outlay.id}`,
      destination: "new",
      label,
      description: `Automatically migrated from ${outlay.category} transaction #${outlay.id}.`,
      startDate: outlay.date,
      matchText: normalizeLegacyDescription(outlay.description),
      remainingCents: amountToCents(outlay.amount),
      outlay,
      repayments: [],
      matchReasons: new Set(),
    });
  }

  const unmatchedRepayments: LegacyReimbursementCandidate[] = [];
  for (const repayment of repayments) {
    const repaymentCents = amountToCents(repayment.amount);
    const repaymentText = normalizeLegacyDescription(repayment.description);
    const eligible = workingCases.filter(
      (candidate) =>
        candidate.remainingCents > 0 && candidate.startDate <= repayment.date,
    );

    let match: AutomaticWorkingCase | undefined;
    let reason: string | undefined;
    if (repaymentText) {
      const descriptionMatches = eligible.filter(
        (candidate) =>
          candidate.matchText && candidate.matchText === repaymentText,
      );
      if (descriptionMatches.length === 1) {
        match = descriptionMatches[0];
        reason = "matching description";
      }
    }
    if (!match) {
      const amountMatches = eligible.filter(
        (candidate) => candidate.remainingCents === repaymentCents,
      );
      if (amountMatches.length === 1) {
        match = amountMatches[0];
        reason = "exact outstanding amount";
      }
    }
    if (!match && eligible.length === 1) {
      match = eligible[0];
      reason = "only open legacy case";
    }

    if (!match || repaymentCents > match.remainingCents) {
      unmatchedRepayments.push(repayment);
      continue;
    }
    match.repayments.push(repayment);
    match.remainingCents -= repaymentCents;
    if (reason) match.matchReasons.add(reason);
  }

  return { candidates, workingCases, unmatchedRepayments };
}

export function previewAutomaticLegacyMigration(): AutomaticLegacyMigrationPreview {
  const plan = buildAutomaticLegacyPlan();
  const proposals = plan.workingCases
    .filter((item) => item.outlay || item.repayments.length > 0)
    .map((item) => ({
      key: item.key,
      label: item.label,
      destination: item.destination,
      outlayDate: item.outlay?.date ?? null,
      outlayAmount: item.outlay ? Number(item.outlay.amount) : 0,
      repaymentCount: item.repayments.length,
      repaymentAmount:
        item.repayments.reduce(
          (total, repayment) => total + amountToCents(repayment.amount),
          0,
        ) / 100,
      matchReasons: [...item.matchReasons],
    }));
  return {
    candidateCount: plan.candidates.length,
    migratableCount: proposals.reduce(
      (total, item) =>
        total + (item.outlayAmount > 0 ? 1 : 0) + item.repaymentCount,
      0,
    ),
    unmatchedRepaymentCount: plan.unmatchedRepayments.length,
    newCaseCount: proposals.filter((item) => item.destination === "new").length,
    existingCaseCount: proposals.filter(
      (item) => item.destination === "existing",
    ).length,
    proposals,
  };
}

export function applyAutomaticLegacyMigration() {
  const plan = buildAutomaticLegacyPlan();
  const applicable = plan.workingCases.filter(
    (item) => item.outlay || item.repayments.length > 0,
  );
  if (applicable.length === 0) {
    throw new Error("No unambiguous legacy rows are ready to migrate.");
  }

  const db = getDb();
  return db.transaction((tx) => {
    let linked = 0;
    let createdCases = 0;
    for (const item of applicable) {
      let caseId = item.caseId;
      if (item.destination === "new") {
        caseId = tx
          .insert(reimbursementCases)
          .values({
            person: item.label,
            description: item.description,
            notes: "Created by reviewed automatic legacy migration.",
          })
          .returning({ id: reimbursementCases.id })
          .get().id;
        createdCases += 1;
      }
      if (!caseId) throw new Error("Automatic migration case was not resolved.");

      const rows = [
        ...(item.outlay ? [item.outlay] : []),
        ...item.repayments,
      ];
      for (const row of rows) {
        const existing = tx
          .select({ id: reimbursementAllocations.id })
          .from(reimbursementAllocations)
          .where(eq(reimbursementAllocations.transactionId, row.id))
          .get();
        if (existing) {
          throw new Error(
            "A proposed transaction was linked elsewhere. Refresh the preview and try again.",
          );
        }
        tx.insert(reimbursementAllocations)
          .values({
            caseId,
            transactionId: row.id,
            role: row.entryType === "spending" ? "outlay" : "repayment",
            amount: row.amount,
          })
          .run();
        linked += 1;
      }
      tx.update(reimbursementCases)
        .set({ updatedAt: sql`(datetime('now'))` })
        .where(eq(reimbursementCases.id, caseId))
        .run();
    }
    return {
      linked,
      createdCases,
      unmatchedRepayments: plan.unmatchedRepayments.length,
    };
  });
}

export function migrateLegacyTransactions(
  rawTransactionIds: number[],
  rawCase: ReimbursementCaseInput,
) {
  const transactionIds = [...new Set(rawTransactionIds)].filter(
    (id) => Number.isInteger(id) && id > 0,
  );
  if (transactionIds.length === 0) {
    throw new Error("Select at least one transaction to migrate.");
  }
  const caseInput = validateCaseInput(rawCase);
  const db = getDb();
  return db.transaction((tx) => {
    const selected = tx
      .select({
        id: transactions.id,
        entryType: transactions.entryType,
        amount: transactions.amount,
        allocationId: reimbursementAllocations.id,
      })
      .from(transactions)
      .leftJoin(
        reimbursementAllocations,
        eq(reimbursementAllocations.transactionId, transactions.id),
      )
      .where(inArray(transactions.id, transactionIds))
      .all();
    if (selected.length !== transactionIds.length) {
      throw new Error("One or more selected transactions no longer exist.");
    }
    if (selected.some((row) => row.allocationId != null)) {
      throw new Error("One or more selected transactions are already linked.");
    }
    const caseId = tx
      .insert(reimbursementCases)
      .values(caseInput)
      .returning({ id: reimbursementCases.id })
      .get().id;
    tx.insert(reimbursementAllocations)
      .values(
        selected.map((row) => ({
          caseId,
          transactionId: row.id,
          role: (row.entryType === "spending"
            ? "outlay"
            : "repayment") as ReimbursementRole,
          amount: row.amount,
        })),
      )
      .run();
    return { caseId, linked: selected.length };
  });
}
