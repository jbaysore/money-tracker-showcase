import { NextResponse } from "next/server";
import { isLoggedInFromRequestHeaders } from "@/lib/session";
import { listTransactions, type TransactionFilters } from "@/lib/transactions";
import { transactionsToCsv } from "@/lib/export-csv";
import type { EntryType } from "@/lib/db/schema";
import { listTransactionReimbursements } from "@/lib/reimbursements";
import { listTransactionContexts } from "@/lib/contexts";
import { listTransactionDebtPayments } from "@/lib/personal-debts";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  if (!(await isLoggedInFromRequestHeaders())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const entryType = searchParams.get("entryType");
  const filters: TransactionFilters = {
    from: searchParams.get("from") || undefined,
    to: searchParams.get("to") || undefined,
    category: searchParams.get("category") || undefined,
    bucket: searchParams.get("bucket") || undefined,
    entryType:
      entryType === "income" || entryType === "spending"
        ? (entryType as EntryType)
        : undefined,
    contextId: (() => {
      const id = Number(searchParams.get("contextId"));
      return Number.isInteger(id) && id > 0 ? id : undefined;
    })(),
    search: searchParams.get("q") || undefined,
  };

  const rows = listTransactions(filters);
  const reimbursements = listTransactionReimbursements(rows.map((row) => row.id));
  const contexts = listTransactionContexts(rows.map((row) => row.id));
  const debtPayments = listTransactionDebtPayments(rows.map((row) => row.id));
  const csv = transactionsToCsv(rows, reimbursements, contexts, debtPayments);
  const filename = `transactions-${new Date().toISOString().slice(0, 10)}.csv`;

  return new NextResponse(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
