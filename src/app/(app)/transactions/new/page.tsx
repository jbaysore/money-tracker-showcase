import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { TransactionForm } from "@/components/transaction-form";
import {
  ENTRY_LAYOUT_COOKIE,
  normalizeEntryLayout,
} from "@/lib/entry-layout";
import { getTransaction, listDistinctValues } from "@/lib/transactions";
import { listEntryOptionsByType } from "@/lib/category-manager";
import { getTemplate } from "@/lib/templates";
import {
  listContextOptions,
  listTemplateContexts,
  listTransactionContexts,
} from "@/lib/contexts";
import {
  getTransactionReimbursement,
  listReimbursementCaseOptions,
} from "@/lib/reimbursements";
import {
  getTransactionDebtPayment,
  listPersonalDebtCaseOptions,
} from "@/lib/personal-debts";

export default async function NewTransactionPage({
  searchParams,
}: {
  searchParams: Promise<{
    error?: string;
    entryType?: string;
    reimbursementCaseId?: string;
    duplicateId?: string;
    templateId?: string;
    debtCaseId?: string;
  }>;
}) {
  const params = await searchParams;
  const duplicateId = params.duplicateId ? Number(params.duplicateId) : null;
  if (
    params.duplicateId &&
    (duplicateId == null || !Number.isInteger(duplicateId) || duplicateId < 1)
  ) {
    notFound();
  }
  const duplicateSource = duplicateId ? getTransaction(duplicateId) : null;
  if (duplicateId && !duplicateSource) notFound();

  // Prefill from a saved template (date defaults to today via the form).
  const templateId = params.templateId ? Number(params.templateId) : null;
  const templateSource =
    !duplicateSource && templateId && Number.isInteger(templateId)
      ? getTemplate(templateId)
      : null;
  if (params.templateId && !duplicateSource && !templateSource) notFound();

  const initialLayout = normalizeEntryLayout(
    (await cookies()).get(ENTRY_LAYOUT_COOKIE)?.value,
  );
  const optionsByType = listEntryOptionsByType();
  const descriptions = listDistinctValues("description");
  const reimbursementCases = listReimbursementCaseOptions();
  const debtCases = listPersonalDebtCaseOptions();
  const contexts = listContextOptions(true);
  const duplicateReimbursement = duplicateSource
    ? getTransactionReimbursement(duplicateSource.id)
    : null;
  const requestedCaseId = duplicateSource
    ? duplicateReimbursement
      ? String(duplicateReimbursement.caseId)
      : undefined
    : params.reimbursementCaseId;
  const preselectedCase = reimbursementCases.find(
    (reimbursementCase) => String(reimbursementCase.id) === requestedCaseId,
  );
  const entryType =
    duplicateSource?.entryType ??
    (params.entryType === "income" ? "income" : "spending");
  const duplicateReimbursementWasOmitted = Boolean(
    duplicateReimbursement && !preselectedCase,
  );
  const duplicateDebtPayment = duplicateSource
    ? getTransactionDebtPayment(duplicateSource.id)
    : null;
  const requestedDebtCase = !duplicateSource
    ? debtCases.find((debt) => String(debt.id) === params.debtCaseId)
    : undefined;
  const defaultContextIds = duplicateSource
    ? listTransactionContexts([duplicateSource.id]).map((context) =>
        String(context.id),
      )
    : templateSource
      ? listTemplateContexts([templateSource.id]).map((context) =>
          String(context.id),
        )
      : [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-2xl font-semibold text-zinc-900">
          {duplicateSource
            ? "Duplicate transaction"
            : templateSource
              ? "Add from template"
              : "Add transaction"}
        </h1>
        <p className="mt-1 text-sm text-zinc-600">
          {duplicateSource
            ? `Review the copy of transaction #${duplicateSource.id}. Saving creates a new transaction and leaves the original unchanged.`
            : templateSource
              ? `Prefilled from the “${templateSource.name}” template. Review and save.`
              : "Date defaults to today. Category and bucket autocomplete from existing entries."}
        </p>
        {duplicateReimbursementWasOmitted ? (
          <p className="mt-1 text-sm text-amber-800">
            The original reimbursement link was not copied because its case is
            written off.
          </p>
        ) : null}
        {duplicateDebtPayment ? (
          <p className="mt-1 text-sm text-amber-800">
            The original debt-repayment link was not copied, so this duplicate will not reduce the debt twice.
          </p>
        ) : null}
      </div>
      <TransactionForm
        mode="create"
        initialLayout={initialLayout}
        optionsByType={optionsByType}
        descriptions={descriptions}
        reimbursementCases={reimbursementCases}
        debtCases={debtCases}
        contexts={contexts}
        error={params.error}
        defaults={
          duplicateSource
            ? {
                date: duplicateSource.date,
                description: duplicateSource.description,
                category: duplicateSource.category,
                bucket: duplicateSource.bucket,
                entryType: duplicateSource.entryType,
                amount: duplicateSource.amount,
                contextIds: defaultContextIds,
                reimbursementMode:
                  duplicateReimbursement && preselectedCase
                    ? duplicateReimbursement.role
                    : "none",
                reimbursementCaseId:
                  duplicateReimbursement && preselectedCase
                    ? String(preselectedCase.id)
                    : "",
                reimbursementAmount:
                  duplicateReimbursement && preselectedCase
                    ? duplicateReimbursement.amount
                    : "",
              }
            : templateSource
            ? {
                description: templateSource.description,
                category: templateSource.category,
                bucket: templateSource.bucket,
                entryType: templateSource.entryType,
                amount: templateSource.amount,
                contextIds: defaultContextIds,
              }
            : preselectedCase
            ? {
                entryType,
                reimbursementMode:
                  entryType === "income" ? "repayment" : "outlay",
                reimbursementCaseId: String(preselectedCase.id),
                reimbursementAmount:
                  entryType === "income" && preselectedCase.balance > 0
                    ? preselectedCase.balance.toFixed(2)
                    : "",
              }
            : requestedDebtCase
              ? {
                  entryType: "spending",
                  debtPaymentMode: "payment",
                  debtCaseId: String(requestedDebtCase.id),
                  debtPaymentAmount: "",
                }
            : undefined
        }
      />
    </div>
  );
}
