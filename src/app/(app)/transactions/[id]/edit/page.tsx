import { cookies } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import { TransactionForm } from "@/components/transaction-form";
import {
  ENTRY_LAYOUT_COOKIE,
  normalizeEntryLayout,
} from "@/lib/entry-layout";
import { getTransaction, listDistinctValues } from "@/lib/transactions";
import { listEntryOptionsByType } from "@/lib/category-manager";
import {
  getTransactionReimbursement,
  listReimbursementCaseOptions,
} from "@/lib/reimbursements";
import { listContextOptions, listTransactionContexts } from "@/lib/contexts";
import {
  getTransactionDebtPayment,
  listPersonalDebtCaseOptions,
} from "@/lib/personal-debts";

export default async function EditTransactionPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const { id: idParam } = await params;
  const { error } = await searchParams;
  const id = Number(idParam);
  if (!Number.isInteger(id) || id < 1) notFound();

  const row = getTransaction(id);
  if (!row) notFound();

  const initialLayout = normalizeEntryLayout(
    (await cookies()).get(ENTRY_LAYOUT_COOKIE)?.value,
  );
  const optionsByType = listEntryOptionsByType();
  const descriptions = listDistinctValues("description");
  const reimbursementCases = listReimbursementCaseOptions(true);
  const reimbursement = getTransactionReimbursement(row.id);
  const debtPayment = getTransactionDebtPayment(row.id);
  const debtCases = listPersonalDebtCaseOptions(true);
  const contexts = listContextOptions(true);
  const contextIds = listTransactionContexts([row.id]).map((context) =>
    String(context.id),
  );

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="font-serif text-2xl font-semibold text-zinc-900">
            Edit transaction
          </h1>
          <p className="mt-1 text-sm text-zinc-600">#{row.id}</p>
        </div>
        <Link
          href={`/transactions/new?duplicateId=${row.id}`}
          className="rounded-md border border-zinc-300 px-3 py-2 text-sm hover:bg-white"
        >
          Duplicate
        </Link>
      </div>
      <TransactionForm
        mode="edit"
        transactionId={row.id}
        initialLayout={initialLayout}
        optionsByType={optionsByType}
        descriptions={descriptions}
        reimbursementCases={reimbursementCases}
        debtCases={debtCases}
        contexts={contexts}
        error={error}
        defaults={{
          date: row.date,
          description: row.description,
          category: row.category,
          bucket: row.bucket,
          entryType: row.entryType,
          amount: row.amount,
          contextIds,
          reimbursementMode: reimbursement?.role ?? "none",
          reimbursementAmount: reimbursement?.amount ?? "",
          reimbursementCaseId: reimbursement
            ? String(reimbursement.caseId)
            : "",
          debtPaymentMode: debtPayment ? "payment" : "none",
          debtPaymentAmount: debtPayment?.amount ?? "",
          debtCaseId: debtPayment ? String(debtPayment.caseId) : "",
        }}
      />
    </div>
  );
}
