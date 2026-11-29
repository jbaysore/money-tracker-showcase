import type { Transaction } from "@/lib/db/schema";
import { monthFromDate } from "@/lib/validation";
import type { TransactionReimbursementView } from "@/lib/reimbursements";
import type { TransactionDebtPaymentView } from "@/lib/personal-debts";

function csvEscape(value: string): string {
  if (/[",\n\r]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export function transactionsToCsv(
  rows: Transaction[],
  reimbursements: TransactionReimbursementView[] = [],
  contexts: Array<{ transactionId: number; name: string }> = [],
  debtPayments: TransactionDebtPaymentView[] = [],
): string {
  const headers = [
    "Month",
    "Date",
    "Description",
    "Category",
    "Bucket",
    "Contexts",
    "Income",
    "Spending",
    "Reimbursement Case ID",
    "Reimbursement Person",
    "Reimbursement Role",
    "Reimbursement Amount",
    "Personal Debt Case ID",
    "Personal Debt Creditor",
    "Personal Debt Payment Amount",
  ];
  const lines = [headers.join(",")];
  const reimbursementMap = new Map(
    reimbursements.map((reimbursement) => [
      reimbursement.transactionId,
      reimbursement,
    ]),
  );
  const contextMap = new Map<number, string[]>();
  for (const context of contexts) {
    const current = contextMap.get(context.transactionId) ?? [];
    current.push(context.name);
    contextMap.set(context.transactionId, current);
  }
  const debtPaymentMap = new Map(
    debtPayments.map((payment) => [payment.transactionId, payment]),
  );

  for (const row of rows) {
    const income = row.entryType === "income" ? row.amount : "";
    const spending = row.entryType === "spending" ? row.amount : "";
    const reimbursement = reimbursementMap.get(row.id);
    const debtPayment = debtPaymentMap.get(row.id);
    lines.push(
      [
        monthFromDate(row.date),
        row.date,
        row.description,
        row.category,
        row.bucket,
        (contextMap.get(row.id) ?? []).sort().join("; "),
        income,
        spending,
        reimbursement?.caseId ?? "",
        reimbursement?.person ?? "",
        reimbursement?.role ?? "",
        reimbursement?.amount ?? "",
        debtPayment?.caseId ?? "",
        debtPayment?.creditor ?? "",
        debtPayment?.amount ?? "",
      ]
        .map((v) => csvEscape(String(v)))
        .join(","),
    );
  }

  return lines.join("\n");
}
