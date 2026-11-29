import { NextResponse } from "next/server";
import { redirectTo } from "@/lib/http";
import { isLoggedInFromRequestHeaders } from "@/lib/session";
import {
  createTransaction,
  deleteTransaction,
  findDuplicateTransaction,
} from "@/lib/transactions";
import { transactionInputSchema } from "@/lib/validation";
import {
  reimbursementSelectionFromFormData,
  setTransactionReimbursement,
} from "@/lib/reimbursements";
import { parseContextIds, setTransactionContexts } from "@/lib/contexts";
import {
  debtPaymentSelectionFromFormData,
  setTransactionDebtPayment,
} from "@/lib/personal-debts";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  // The step-by-step form submits via fetch with `Accept: application/json` so
  // it can show errors without losing the user's entries. A plain form POST
  // (no JS) still gets the redirect flow.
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

  const formData = await request.formData();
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
      : redirectTo(`/transactions/new?error=${encodeURIComponent(message)}`);
  }

  // Warn on an exact duplicate so accidental double-entries can be caught, but
  // let the user bypass it by resubmitting with confirmDuplicate. Only the
  // interactive (JSON) path can confirm, so the no-JS fallback skips the guard.
  const confirmDuplicate =
    String(formData.get("confirmDuplicate") ?? "") === "1";
  if (wantsJson && !confirmDuplicate) {
    const duplicate = findDuplicateTransaction(
      parsed.data,
      undefined,
      parseContextIds(formData),
    );
    if (duplicate) {
      return NextResponse.json(
        {
          ok: false,
          duplicate: true,
          error: `An identical transaction already exists (#${duplicate.id} on ${duplicate.date}). Save anyway to add another copy.`,
        },
        { status: 409 },
      );
    }
  }

  let createdId: number | null = null;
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
    const created = createTransaction(parsed.data);
    createdId = created.id;
    setTransactionReimbursement(created.id, reimbursement);
    setTransactionContexts(created.id, parseContextIds(formData));
    setTransactionDebtPayment(created.id, debtPayment);
  } catch (error) {
    if (createdId != null) deleteTransaction(createdId, { record: false });
    const message =
      error instanceof Error ? error.message : "Could not create transaction";
    return wantsJson
      ? NextResponse.json({ ok: false, error: message }, { status: 400 })
      : redirectTo(`/transactions/new?error=${encodeURIComponent(message)}`);
  }

  return wantsJson
    ? NextResponse.json({ ok: true })
    : redirectTo("/transactions", 303);
}
