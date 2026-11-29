import { NextResponse } from "next/server";
import { redirectTo } from "@/lib/http";
import { isLoggedInFromRequestHeaders } from "@/lib/session";
import {
  deleteTransaction,
  getTransaction,
  updateTransaction,
  updateTransactionFields,
} from "@/lib/transactions";
import {
  transactionFieldsSchema,
  transactionInputSchema,
} from "@/lib/validation";
import {
  getTransactionReimbursement,
  reimbursementSelectionFromFormData,
  setTransactionReimbursement,
  type ReimbursementSelection,
} from "@/lib/reimbursements";
import {
  contextIdsForTransactions,
  parseContextIds,
  setTransactionContexts,
} from "@/lib/contexts";
import {
  debtPaymentSelectionFromFormData,
  getTransactionDebtPayment,
  setTransactionDebtPayment,
  type PersonalDebtPaymentSelection,
} from "@/lib/personal-debts";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

// Inline table editing of description/category/bucket only. Always JSON (the
// table cells save via fetch); amount, date, type, and reimbursements are
// untouched by this path.
export async function PATCH(request: Request, { params }: Params) {
  if (!(await isLoggedInFromRequestHeaders())) {
    return NextResponse.json(
      { ok: false, error: "Your session expired. Please log in again." },
      { status: 401 },
    );
  }

  const { id: idParam } = await params;
  const id = Number(idParam);
  if (!Number.isInteger(id) || id < 1) {
    return NextResponse.json({ ok: false, error: "Invalid id" }, { status: 400 });
  }

  const formData = await request.formData();
  const parsed = transactionFieldsSchema.safeParse({
    description: String(formData.get("description") ?? ""),
    category: String(formData.get("category") ?? ""),
    bucket: String(formData.get("bucket") ?? ""),
  });
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return NextResponse.json(
      {
        ok: false,
        error: issue?.message ?? "Invalid input",
        field: issue?.path[0]?.toString(),
      },
      { status: 400 },
    );
  }

  const updated = updateTransactionFields(id, parsed.data);
  if (!updated) {
    return NextResponse.json(
      { ok: false, error: "Transaction not found." },
      { status: 404 },
    );
  }

  return NextResponse.json({
    ok: true,
    transaction: {
      id: updated.id,
      description: updated.description,
      category: updated.category,
      bucket: updated.bucket,
    },
  });
}

export async function POST(request: Request, { params }: Params) {
  // The step-by-step form submits via fetch with `Accept: application/json` so
  // it can show errors without losing the user's entries. A plain form POST
  // (no JS) still gets the redirect flow. Delete always uses a plain form.
  const wantsJson =
    request.headers.get("accept")?.includes("application/json") ?? false;

  if (!(await isLoggedInFromRequestHeaders())) {
    return wantsJson
      ? NextResponse.json(
          { ok: false, error: "Your session expired. Please log in again." },
          { status: 401 },
        )
      : redirectTo("/login");
  }

  const { id: idParam } = await params;
  const id = Number(idParam);
  if (!Number.isInteger(id) || id < 1) {
    return wantsJson
      ? NextResponse.json({ ok: false, error: "Invalid id" }, { status: 400 })
      : redirectTo("/transactions", 303);
  }

  const formData = await request.formData();
  const intent = String(formData.get("intent") ?? "update");

  if (intent === "delete") {
    deleteTransaction(id);
    return redirectTo("/transactions", 303);
  }

  const parsed = transactionInputSchema.safeParse({
    date: String(formData.get("date") ?? ""),
    description: String(formData.get("description") ?? ""),
    category: String(formData.get("category") ?? ""),
    bucket: String(formData.get("bucket") ?? ""),
    entryType: String(formData.get("entryType") ?? ""),
    amount: String(formData.get("amount") ?? ""),
  });

  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const field = issue?.path[0]?.toString();
    const message = issue?.message ?? "Invalid input";
    return wantsJson
      ? NextResponse.json({ ok: false, error: message, field }, { status: 400 })
      : redirectTo(
          `/transactions/${id}/edit?error=${encodeURIComponent(message)}`,
          303,
        );
  }

  const previous = getTransaction(id);
  const previousAllocation = getTransactionReimbursement(id);
  const previousContextIds = contextIdsForTransactions([id]).get(id) ?? [];
  const previousDebtPayment = getTransactionDebtPayment(id);
  const previousDebtSelection: PersonalDebtPaymentSelection = previousDebtPayment
    ? { caseId: previousDebtPayment.caseId, amount: previousDebtPayment.amount }
    : null;
  const previousSelection: ReimbursementSelection = previousAllocation
    ? {
        role: previousAllocation.role,
        amount: previousAllocation.amount,
        caseId: previousAllocation.caseId,
      }
    : null;
  const updated = updateTransaction(id, parsed.data);
  if (!updated) {
    return wantsJson
      ? NextResponse.json(
          { ok: false, error: "Transaction not found." },
          { status: 404 },
        )
      : redirectTo("/transactions?error=not-found", 303);
  }

  try {
    const reimbursement = reimbursementSelectionFromFormData(
      formData,
      parsed.data.entryType,
    );
    const debtPayment = debtPaymentSelectionFromFormData(
      formData,
      parsed.data.entryType,
    );
    if (reimbursement && debtPayment) {
      throw new Error("A transaction cannot be both reimbursable and a personal debt repayment.");
    }
    setTransactionReimbursement(id, reimbursement);
    setTransactionContexts(id, parseContextIds(formData));
    setTransactionDebtPayment(id, debtPayment);
  } catch (error) {
    if (previous) {
      updateTransaction(id, {
        date: previous.date,
        description: previous.description,
        category: previous.category,
        bucket: previous.bucket,
        entryType: previous.entryType,
        amount: previous.amount,
      });
      setTransactionReimbursement(id, previousSelection);
      setTransactionContexts(id, previousContextIds);
      setTransactionDebtPayment(id, previousDebtSelection);
    }
    const message =
      error instanceof Error ? error.message : "Could not update transaction";
    return wantsJson
      ? NextResponse.json({ ok: false, error: message }, { status: 400 })
      : redirectTo(
          `/transactions/${id}/edit?error=${encodeURIComponent(message)}`,
          303,
        );
  }

  return wantsJson
    ? NextResponse.json({ ok: true })
    : redirectTo("/transactions", 303);
}
