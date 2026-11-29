import Link from "next/link";
import type { Transaction } from "@/lib/db/schema";
import type { CurrencyFormatter } from "@/lib/currency";
import { EditableTransactionCells } from "@/components/editable-transaction-cells";
import { TransactionRowActions } from "@/components/transaction-row-actions";
import {
  SelectAllCheckbox,
  SelectionCheckbox,
} from "@/components/transaction-selection";
import type { TransactionReimbursementView } from "@/lib/reimbursements";
import type {
  SortDirection,
  SplitGroupSummary,
  TransactionSort,
} from "@/lib/transactions";
import type { TransactionDebtPaymentView } from "@/lib/personal-debts";

function SplitChip({
  id,
  summary,
  formatCurrency,
}: {
  id: number;
  summary: SplitGroupSummary | undefined;
  formatCurrency: CurrencyFormatter;
}) {
  return (
    <Link
      href={`/transactions/${id}/split`}
      title="Part of a split purchase — edit the split"
      className="inline-flex w-fit items-center gap-1 rounded-full bg-violet-50 px-2 py-1 text-xs font-medium text-violet-800 hover:bg-violet-100"
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="h-3 w-3"
      >
        <path d="M6 3v6a3 3 0 0 0 3 3h6a3 3 0 0 1 3 3v6" />
        <path d="m15 9 3-3-3-3" />
        <path d="M6 15v6" />
      </svg>
      {summary
        ? `Split ${formatCurrency(summary.total)} · ${summary.count} parts`
        : "Split"}
    </Link>
  );
}

function ReviewedBadge() {
  return (
    <span
      title="Reviewed"
      className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-800"
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="h-3 w-3"
      >
        <path d="M20 6 9 17l-5-5" />
      </svg>
      Reviewed
    </span>
  );
}

/**
 * The split, reimbursement and personal-debt links for one row. Shared by the
 * table and the card list, and always visible: the table used to fade these out
 * on hover to make room for row buttons, which hid exactly the information
 * someone pointing at a row was looking for.
 */
function LinkChips({
  row,
  reimbursement,
  debtPayment,
  splitGroups,
  formatCurrency,
}: {
  row: Transaction;
  reimbursement: TransactionReimbursementView | undefined;
  debtPayment: TransactionDebtPaymentView | undefined;
  splitGroups: Map<string, SplitGroupSummary>;
  formatCurrency: CurrencyFormatter;
}) {
  const hasAny = row.splitGroupId || reimbursement || debtPayment;
  if (!hasAny) return <span className="text-zinc-400">—</span>;
  return (
    <div className="flex flex-col items-start gap-1">
      {row.splitGroupId ? (
        <SplitChip
          id={row.id}
          summary={splitGroups.get(row.splitGroupId)}
          formatCurrency={formatCurrency}
        />
      ) : null}
      {reimbursement ? (
        <Link
          href={`/reimbursements/${reimbursement.caseId}`}
          className="inline-flex rounded-full bg-sky-50 px-2 py-1 text-xs text-sky-900"
        >
          {reimbursement.role === "outlay" ? "Owed" : "Repaid"}{" "}
          {formatCurrency(reimbursement.amount)} · {reimbursement.person}
        </Link>
      ) : null}
      {debtPayment ? (
        <Link
          href={`/personal-debts/${debtPayment.caseId}`}
          className="inline-flex rounded-full bg-rose-50 px-2 py-1 text-xs text-rose-900"
        >
          Repaid {formatCurrency(debtPayment.amount)} · {debtPayment.creditor}
        </Link>
      ) : null}
    </div>
  );
}

function SortableHeader({
  column,
  label,
  sort,
  dir,
  hrefForSort,
  align = "left",
}: {
  column: TransactionSort;
  label: string;
  sort: TransactionSort;
  dir: SortDirection;
  hrefForSort: (column: TransactionSort) => string;
  align?: "left" | "right";
}) {
  const active = sort === column;
  return (
    <th
      className={`px-3 py-2 font-medium ${align === "right" ? "text-right" : ""}`}
      aria-sort={active ? (dir === "asc" ? "ascending" : "descending") : "none"}
    >
      <Link
        href={hrefForSort(column)}
        className={`inline-flex items-center gap-1 hover:text-zinc-900 ${
          active ? "text-zinc-900" : ""
        }`}
      >
        {label}
        <span aria-hidden="true" className="text-xs text-zinc-400">
          {active ? (dir === "asc" ? "▲" : "▼") : "↕"}
        </span>
      </Link>
    </th>
  );
}

export function TransactionTable({
  rows,
  reimbursements,
  sort,
  dir,
  hrefForSort,
  categoryOptions,
  bucketOptions,
  splitGroups,
  contexts,
  debtPayments,
  formatCurrency,
  reportAmounts = false,
  cashFlow = false,
}: {
  rows: Transaction[];
  reimbursements: TransactionReimbursementView[];
  sort: TransactionSort;
  dir: SortDirection;
  hrefForSort: (column: TransactionSort) => string;
  categoryOptions: string[];
  bucketOptions: string[];
  splitGroups: Map<string, SplitGroupSummary>;
  contexts: Array<{
    transactionId: number;
    id: number;
    name: string;
    archived: boolean;
  }>;
  debtPayments: TransactionDebtPaymentView[];
  formatCurrency: CurrencyFormatter;
  reportAmounts?: boolean;
  cashFlow?: boolean;
}) {
  if (rows.length === 0) {
    return (
      <p className="rounded-md border border-dashed border-zinc-300 px-4 py-8 text-center text-sm text-zinc-500">
        No transactions yet.{" "}
        <Link href="/transactions/new" className="underline">
          Add one
        </Link>{" "}
        or{" "}
        <Link href="/import" className="underline">
          import from Excel
        </Link>
        .
      </p>
    );
  }

  const reimbursementMap = new Map(
    reimbursements.map((reimbursement) => [
      reimbursement.transactionId,
      reimbursement,
    ]),
  );
  const contextMap = new Map<number, typeof contexts>();
  for (const context of contexts) {
    const current = contextMap.get(context.transactionId) ?? [];
    current.push(context);
    contextMap.set(context.transactionId, current);
  }
  const debtPaymentMap = new Map(
    debtPayments.map((payment) => [payment.transactionId, payment]),
  );
  const amountForReport = (
    row: Transaction,
    reimbursement: TransactionReimbursementView | undefined,
  ) =>
    reportAmounts && !cashFlow
      ? Math.max(Number(row.amount) - Number(reimbursement?.amount ?? 0), 0)
      : Number(row.amount);

  // NOTE: the table (md and up) and the card list (below md) render the same
  // rows — when adding a field to one, keep the other in sync.
  return (
    <>
    <div className="hidden overflow-x-auto rounded-md border border-zinc-200 md:block">
      <table className="min-w-full divide-y divide-zinc-200 text-sm">
        <thead className="bg-zinc-50 text-left text-zinc-600">
          <tr>
            <th className="w-10 px-3 py-2">
              <SelectAllCheckbox />
              <span className="sr-only">Select all</span>
            </th>
            <SortableHeader
              column="date"
              label="Date"
              sort={sort}
              dir={dir}
              hrefForSort={hrefForSort}
            />
            <SortableHeader
              column="description"
              label="Description"
              sort={sort}
              dir={dir}
              hrefForSort={hrefForSort}
            />
            <SortableHeader
              column="category"
              label="Category"
              sort={sort}
              dir={dir}
              hrefForSort={hrefForSort}
            />
            <th className="px-3 py-2 font-medium">Bucket</th>
            <th className="px-3 py-2 font-medium">Contexts</th>
            <th className="px-3 py-2 font-medium">Type</th>
            <th className="px-3 py-2 font-medium">Reviewed</th>
            <SortableHeader
              column="amount"
              label={reportAmounts ? "Report amount" : "Amount"}
              sort={sort}
              dir={dir}
              hrefForSort={hrefForSort}
              align="right"
            />
            <th className="px-3 py-2 font-medium">Links</th>
            <th className="px-3 py-2 font-medium">
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-zinc-100 bg-white">
          {rows.map((row) => {
            const reimbursement = reimbursementMap.get(row.id);
            const debtPayment = debtPaymentMap.get(row.id);
            const reportAmount = amountForReport(row, reimbursement);
            const adjusted =
              reportAmounts &&
              !cashFlow &&
              Math.abs(reportAmount - Number(row.amount)) > 0.000_001;
            return (
            <tr key={row.id} className="group hover:bg-zinc-50">
              <td className="px-3 py-2">
                <SelectionCheckbox id={row.id} />
              </td>
              <td className="whitespace-nowrap px-3 py-2">{row.date}</td>
              <EditableTransactionCells
                key={`${row.id}:${row.description}:${row.category}:${row.bucket}`}
                id={row.id}
                description={row.description}
                category={row.category}
                bucket={row.bucket}
                categoryOptions={categoryOptions}
                bucketOptions={bucketOptions}
              />
              <td className="px-3 py-2">
                <div className="flex min-w-32 flex-wrap gap-1">
                  {(contextMap.get(row.id) ?? []).map((context) => (
                    <span
                      key={context.id}
                      className="inline-flex rounded-full bg-amber-50 px-2 py-0.5 text-xs text-amber-900"
                    >
                      {context.name}
                    </span>
                  ))}
                </div>
              </td>
              <td className="px-3 py-2 capitalize">{row.entryType}</td>
              <td className="px-3 py-2">
                {row.reviewed ? <ReviewedBadge /> : null}
              </td>
              <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums">
                <span className="font-medium">
                  {formatCurrency(reportAmount)}
                </span>
                {adjusted ? (
                  <span className="block text-xs text-zinc-400">
                    original {formatCurrency(row.amount)}
                  </span>
                ) : null}
              </td>
              <td className="px-3 py-2">
                <LinkChips
                  row={row}
                  reimbursement={reimbursement}
                  debtPayment={debtPayment}
                  splitGroups={splitGroups}
                  formatCurrency={formatCurrency}
                />
              </td>
              <td className="whitespace-nowrap px-3 py-2">
                <TransactionRowActions
                  id={row.id}
                  isSplit={Boolean(row.splitGroupId)}
                  layout="table"
                />
              </td>
            </tr>
            );
          })}
        </tbody>
      </table>
    </div>

    {/* Mobile card list (below md). Month is omitted (derived from date);
        the −/+ sign carries the entry type. */}
    <ul className="space-y-2 md:hidden">
      {rows.map((row) => {
        const reimbursement = reimbursementMap.get(row.id);
        const debtPayment = debtPaymentMap.get(row.id);
        const reportAmount = amountForReport(row, reimbursement);
        const adjusted =
          reportAmounts &&
          !cashFlow &&
          Math.abs(reportAmount - Number(row.amount)) > 0.000_001;
        return (
          <li
            key={row.id}
            className="rounded-md border border-zinc-200 bg-white p-3"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 items-start gap-3">
                <span className="pt-0.5">
                  <SelectionCheckbox id={row.id} />
                </span>
                <div className="min-w-0">
                  <p className="truncate font-medium text-zinc-900">
                    {row.description || row.category}
                  </p>
                  <p className="mt-0.5 text-xs text-zinc-500">
                    {row.date} · {row.category} · {row.bucket}
                  </p>
                  <div className="mt-1 flex flex-wrap gap-1">
                    {row.reviewed ? <ReviewedBadge /> : null}
                    {row.splitGroupId ? (
                      <SplitChip
                        id={row.id}
                        summary={splitGroups.get(row.splitGroupId)}
                        formatCurrency={formatCurrency}
                      />
                    ) : null}
                    {(contextMap.get(row.id) ?? []).map((context) => (
                      <span
                        key={context.id}
                        className="inline-flex rounded-full bg-amber-50 px-2 py-0.5 text-xs text-amber-900"
                      >
                        {context.name}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
              <div className="shrink-0 text-right tabular-nums">
                <p className="font-medium">
                  {row.entryType === "spending" ? "−" : "+"}
                  {formatCurrency(reportAmount)}
                </p>
                {adjusted ? (
                  <p className="text-xs text-zinc-400">
                    original {formatCurrency(row.amount)}
                  </p>
                ) : null}
              </div>
            </div>
            <div className="mt-2 flex flex-wrap items-end justify-between gap-2">
              {row.splitGroupId || reimbursement || debtPayment ? (
                <LinkChips
                  row={row}
                  reimbursement={reimbursement}
                  debtPayment={debtPayment}
                  splitGroups={splitGroups}
                  formatCurrency={formatCurrency}
                />
              ) : (
                <span />
              )}
              <TransactionRowActions
                id={row.id}
                isSplit={Boolean(row.splitGroupId)}
                layout="card"
              />
            </div>
          </li>
        );
      })}
    </ul>
    </>
  );
}
