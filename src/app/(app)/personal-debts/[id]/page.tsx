import Link from "next/link";
import { notFound } from "next/navigation";
import { PersonalDebtActions } from "@/components/personal-debt-actions";
import { getPersonalDebtCase } from "@/lib/personal-debts";
import { createCurrencyFormatter, type CurrencyFormatter } from "@/lib/currency";
import { getCurrencySettings } from "@/lib/currency-settings";

export default async function PersonalDebtPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id < 1) notFound();
  const debt = getPersonalDebtCase(id);
  if (!debt) notFound();
  const formatCurrency = createCurrencyFormatter(getCurrencySettings());

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Link href="/personal-debts" className="text-sm text-zinc-500 underline">Debts I owe</Link>
          <h1 className="mt-1 font-serif text-2xl font-semibold text-zinc-900">{debt.creditor}</h1>
          <p className="mt-1 text-sm text-zinc-600">{debt.description || `Personal debt #${id}`}</p>
        </div>
        {!debt.forgivenAt ? (
          <Link
            href={`/transactions/new?entryType=spending&debtCaseId=${id}`}
            className="rounded-md bg-zinc-900 px-3 py-2 text-sm font-medium text-white"
          >
            Add repayment
          </Link>
        ) : null}
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Summary label="Original" value={debt.originalAmount} formatCurrency={formatCurrency} />
        <Summary label="Repaid" value={debt.repaid} formatCurrency={formatCurrency} />
        <Summary label="Still owed" value={debt.balance} formatCurrency={formatCurrency} />
        <div className="rounded-md border border-zinc-200 bg-white px-4 py-3">
          <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">Status</p>
          <p className="mt-1 text-lg font-semibold capitalize text-zinc-900">{debt.status}</p>
          {debt.dueDate ? <p className="text-xs text-zinc-500">Due {debt.dueDate}</p> : null}
        </div>
      </div>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold text-zinc-900">Repayments</h2>
        {debt.payments.length === 0 ? (
          <p className="rounded-md border border-dashed border-zinc-300 px-4 py-8 text-center text-sm text-zinc-500">
            No linked repayments yet. Add a spending transaction when you pay this person.
          </p>
        ) : (
          <>
          <div className="hidden overflow-x-auto rounded-md border border-zinc-200 bg-white md:block">
            <table className="min-w-full divide-y divide-zinc-200 text-sm">
              <thead className="bg-zinc-50 text-left text-zinc-600">
                <tr>
                  <th className="px-3 py-2 font-medium">Date</th>
                  <th className="px-3 py-2 font-medium">Description</th>
                  <th className="px-3 py-2 font-medium">Category</th>
                  <th className="px-3 py-2 text-right font-medium">Transaction</th>
                  <th className="px-3 py-2 text-right font-medium">Applied</th>
                  <th className="px-3 py-2 font-medium">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {debt.payments.map((payment) => (
                  <tr key={payment.paymentId}>
                    <td className="whitespace-nowrap px-3 py-2">{payment.date}</td>
                    <td className="px-3 py-2">{payment.transactionDescription || "—"}</td>
                    <td className="px-3 py-2">{payment.category}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{formatCurrency(payment.transactionAmount)}</td>
                    <td className="px-3 py-2 text-right font-medium tabular-nums">{formatCurrency(payment.amount)}</td>
                    <td className="px-3 py-2">
                      <Link href={`/transactions/${payment.transactionId}/edit`} className="underline">Edit</Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className="space-y-2 md:hidden">
            {debt.payments.map((payment) => (
              <li key={payment.paymentId} className="rounded-md border border-zinc-200 bg-white p-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate font-medium">{payment.transactionDescription || payment.category}</p>
                    <p className="text-xs text-zinc-500">{payment.date} · {payment.category}</p>
                  </div>
                  <p className="shrink-0 font-semibold tabular-nums">{formatCurrency(payment.amount)}</p>
                </div>
                <Link href={`/transactions/${payment.transactionId}/edit`} className="mt-1 inline-flex py-2 text-sm underline">Edit transaction</Link>
              </li>
            ))}
          </ul>
          </>
        )}
      </section>

      <PersonalDebtActions
        id={id}
        creditor={debt.creditor}
        description={debt.description}
        originalAmount={debt.originalAmount}
        dueDate={debt.dueDate}
        notes={debt.notes}
        forgiven={Boolean(debt.forgivenAt)}
        hasPayments={debt.payments.length > 0}
      />
    </div>
  );
}

function Summary({ label, value, formatCurrency }: { label: string; value: number; formatCurrency: CurrencyFormatter }) {
  return (
    <div className="rounded-md border border-zinc-200 bg-white px-4 py-3">
      <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">{label}</p>
      <p className="mt-1 text-xl font-semibold tabular-nums text-zinc-900">{formatCurrency(value)}</p>
    </div>
  );
}
