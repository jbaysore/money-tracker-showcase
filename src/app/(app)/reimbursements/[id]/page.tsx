import Link from "next/link";
import { notFound } from "next/navigation";
import { ReimbursementCaseActions } from "@/components/reimbursement-case-actions";
import { getReimbursementCase } from "@/lib/reimbursements";
import { createCurrencyFormatter, type CurrencyFormatter } from "@/lib/currency";
import { getCurrencySettings } from "@/lib/currency-settings";

export default async function ReimbursementCasePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id < 1) notFound();
  const reimbursementCase = getReimbursementCase(id);
  if (!reimbursementCase) notFound();
  const formatCurrency = createCurrencyFormatter(getCurrencySettings());

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Link href="/reimbursements" className="text-sm text-zinc-500 underline">
            Reimbursements
          </Link>
          <h1 className="mt-1 font-serif text-2xl font-semibold text-zinc-900">
            {reimbursementCase.person}
          </h1>
          <p className="mt-1 text-sm text-zinc-600">
            {reimbursementCase.description || `Reimbursement case #${id}`}
          </p>
        </div>
        {!reimbursementCase.writtenOffAt ? (
          <div className="flex gap-2">
            <Link
              href={`/transactions/new?entryType=spending&reimbursementCaseId=${id}`}
              className="rounded-md border border-zinc-300 px-3 py-2 text-sm hover:bg-white"
            >
              Add expense
            </Link>
            <Link
              href={`/transactions/new?entryType=income&reimbursementCaseId=${id}`}
              className="rounded-md bg-zinc-900 px-3 py-2 text-sm font-medium text-white"
            >
              Add repayment
            </Link>
          </div>
        ) : null}
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Summary label="Paid for others" value={reimbursementCase.outlay} formatCurrency={formatCurrency} />
        <Summary label="Repaid" value={reimbursementCase.repaid} formatCurrency={formatCurrency} />
        <Summary label="Balance" value={reimbursementCase.balance} formatCurrency={formatCurrency} />
        <div className="rounded-md border border-zinc-200 bg-white px-4 py-3">
          <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">
            Status
          </p>
          <p className="mt-1 text-lg font-semibold capitalize text-zinc-900">
            {reimbursementCase.status.replace("_", " ")}
          </p>
        </div>
      </div>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold text-zinc-900">Timeline</h2>
        {reimbursementCase.allocations.length === 0 ? (
          <p className="rounded-md border border-dashed border-zinc-300 px-4 py-8 text-center text-sm text-zinc-500">
            No linked transactions yet.
          </p>
        ) : (
          <>
          {/* NOTE: the table (md and up) and the card list (below md) render
              the same allocations — keep the two in sync. */}
          <div className="hidden overflow-x-auto rounded-md border border-zinc-200 bg-white md:block">
            <table className="min-w-full divide-y divide-zinc-200 text-sm">
              <thead className="bg-zinc-50 text-left text-zinc-600">
                <tr>
                  <th className="px-3 py-2 font-medium">Date</th>
                  <th className="px-3 py-2 font-medium">Role</th>
                  <th className="px-3 py-2 font-medium">Description</th>
                  <th className="px-3 py-2 font-medium">Category</th>
                  <th className="px-3 py-2 font-medium text-right">
                    Transaction
                  </th>
                  <th className="px-3 py-2 font-medium text-right">Linked</th>
                  <th className="px-3 py-2 font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {reimbursementCase.allocations.map((allocation) => (
                  <tr key={allocation.allocationId}>
                    <td className="whitespace-nowrap px-3 py-2">
                      {allocation.date}
                    </td>
                    <td className="px-3 py-2 capitalize">
                      {allocation.role}
                    </td>
                    <td className="px-3 py-2">
                      {allocation.transactionDescription || "—"}
                    </td>
                    <td className="px-3 py-2">{allocation.category}</td>
                    <td className="px-3 py-2 text-right tabular-nums">
                      {formatCurrency(allocation.transactionAmount)}
                    </td>
                    <td className="px-3 py-2 text-right font-medium tabular-nums">
                      {formatCurrency(allocation.amount)}
                    </td>
                    <td className="px-3 py-2">
                      <div className="flex items-center gap-2">
                        <Link
                          href={`/transactions/${allocation.transactionId}/edit`}
                          className="underline"
                        >
                          Edit
                        </Link>
                        <Link
                          href={`/transactions/new?duplicateId=${allocation.transactionId}`}
                          className="underline"
                        >
                          Duplicate
                        </Link>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile card list. The transaction amount is shown as
              "of $X" only when the linked amount is partial. */}
          <ul className="space-y-2 md:hidden">
            {reimbursementCase.allocations.map((allocation) => (
              <li
                key={allocation.allocationId}
                className="rounded-md border border-zinc-200 bg-white p-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate font-medium text-zinc-900">
                      {allocation.transactionDescription || allocation.category}
                    </p>
                    <p className="mt-0.5 text-xs capitalize text-zinc-500">
                      {allocation.date} · {allocation.role} ·{" "}
                      {allocation.category}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="font-medium tabular-nums">
                      {formatCurrency(allocation.amount)}
                    </p>
                    {allocation.amount !== allocation.transactionAmount ? (
                      <p className="text-xs tabular-nums text-zinc-500">
                        of {formatCurrency(allocation.transactionAmount)}
                      </p>
                    ) : null}
                  </div>
                </div>
                <div className="mt-1 flex items-center gap-5 text-sm">
                  <Link
                    href={`/transactions/${allocation.transactionId}/edit`}
                    className="py-2 underline"
                  >
                    Edit
                  </Link>
                  <Link
                    href={`/transactions/new?duplicateId=${allocation.transactionId}`}
                    className="py-2 underline"
                  >
                    Duplicate
                  </Link>
                </div>
              </li>
            ))}
          </ul>
          </>
        )}
      </section>

      <ReimbursementCaseActions
        id={id}
        person={reimbursementCase.person}
        description={reimbursementCase.description}
        dueDate={reimbursementCase.dueDate}
        notes={reimbursementCase.notes}
        settled={reimbursementCase.status === "settled"}
        writtenOff={Boolean(reimbursementCase.writtenOffAt)}
        hasAllocations={reimbursementCase.allocations.length > 0}
      />
    </div>
  );
}

function Summary({ label, value, formatCurrency }: { label: string; value: number; formatCurrency: CurrencyFormatter }) {
  return (
    <div className="rounded-md border border-zinc-200 bg-white px-4 py-3">
      <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">
        {label}
      </p>
      <p className="mt-1 text-xl font-semibold tabular-nums text-zinc-900">
        {formatCurrency(value)}
      </p>
    </div>
  );
}
