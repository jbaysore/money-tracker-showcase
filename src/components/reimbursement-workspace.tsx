"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useCurrencyFormatter } from "@/components/currency-provider";
import { ReimbursementCaseWizard } from "@/components/reimbursement-case-wizard";
import type {
  AutomaticLegacyMigrationPreview,
  ReimbursementCaseSummary,
  ReimbursementStatus,
} from "@/lib/reimbursements";
import type { EntryType } from "@/lib/db/schema";

type LegacyCandidate = {
  id: number;
  date: string;
  description: string;
  category: string;
  bucket: string;
  entryType: EntryType;
  amount: string;
};

const inputClass =
  "w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900";

function statusLabel(status: ReimbursementStatus) {
  return status.replace("_", " ");
}

function statusClass(status: ReimbursementStatus) {
  if (status === "settled") return "bg-emerald-50 text-emerald-900";
  if (status === "overpaid") return "bg-amber-50 text-amber-900";
  if (status === "written_off") return "bg-zinc-100 text-zinc-600";
  return "bg-sky-50 text-sky-900";
}

export function ReimbursementWorkspace({
  cases,
  legacyCandidates,
  automaticPreview,
}: {
  cases: ReimbursementCaseSummary[];
  legacyCandidates: LegacyCandidate[];
  automaticPreview: AutomaticLegacyMigrationPreview;
}) {
  const router = useRouter();
  const formatCurrency = useCurrencyFormatter();
  const [filter, setFilter] = useState<"open" | "settled" | "all">("open");
  // Case creation lives in a step-by-step dialog rather than a permanent form,
  // so this page stays the list of cases.
  const [wizardOpen, setWizardOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const openCases = cases.filter(
    (item) =>
      item.status === "outstanding" ||
      item.status === "partial" ||
      item.status === "overpaid",
  );
  const owed = cases
    .filter((item) => item.status !== "written_off")
    .reduce((total, item) => total + Math.max(item.balance, 0), 0);
  const visibleCases = cases.filter((item) => {
    if (filter === "all") return true;
    if (filter === "settled") {
      return item.status === "settled" || item.status === "written_off";
    }
    return openCases.some((open) => open.id === item.id);
  });

  async function submitForm(
    endpoint: string,
    form: HTMLFormElement,
    success: string,
  ) {
    setPending(true);
    setError(null);
    setMessage(null);
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { Accept: "application/json" },
        body: new FormData(form),
      });
      const data = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        caseId?: number;
      };
      if (!response.ok || !data.ok) {
        setError(data.error ?? "Could not save reimbursement.");
        return;
      }
      setMessage(success);
      form.reset();
      router.refresh();
      if (data.caseId) router.push(`/reimbursements/${data.caseId}`);
    } catch {
      setError("Could not save reimbursement. Please try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="space-y-8">
      <div
        className={`grid gap-3 ${
          legacyCandidates.length > 0 ? "sm:grid-cols-3" : "sm:grid-cols-2"
        }`}
      >
        <div className="rounded-md border border-zinc-200 bg-white px-4 py-3">
          <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">
            Owed to me
          </p>
          <p className="mt-1 text-2xl font-semibold tabular-nums">
            {formatCurrency(owed)}
          </p>
        </div>
        <div className="rounded-md border border-zinc-200 bg-white px-4 py-3">
          <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">
            Open cases
          </p>
          <p className="mt-1 text-2xl font-semibold tabular-nums">
            {openCases.length}
          </p>
        </div>
        {/* A one-time migration: once nothing is left to review, the counter
            has nothing to say and the tile is dropped. */}
        {legacyCandidates.length > 0 ? (
          <div className="rounded-md border border-zinc-200 bg-white px-4 py-3">
            <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">
              Legacy rows to review
            </p>
            <p className="mt-1 text-2xl font-semibold tabular-nums">
              {legacyCandidates.length}
            </p>
          </div>
        ) : null}
      </div>

      {error ? (
        <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
          {error}
        </p>
      ) : null}
      {message ? (
        <p className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
          {message}
        </p>
      ) : null}

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-zinc-900">Cases</h2>
            <p className="text-sm text-zinc-500">
              Balances are calculated from linked spending and repayments.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex gap-1 rounded-md border border-zinc-200 bg-white p-1 text-sm">
              {/* Real casing in the markup: CSS capitalize leaves the accessible
                  name lowercase. */}
              {(
                [
                  { value: "open", label: "Open" },
                  { value: "settled", label: "Settled" },
                  { value: "all", label: "All" },
                ] as const
              ).map(({ value, label }) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={filter === value}
                  onClick={() => setFilter(value)}
                  className={
                    filter === value
                      ? "rounded bg-zinc-900 px-3 py-2 text-white md:py-1.5"
                      : "rounded px-3 py-2 text-zinc-600 md:py-1.5"
                  }
                >
                  {label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setWizardOpen(true)}
              className="min-h-11 rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800"
            >
              Log a case
            </button>
          </div>
        </div>

        {visibleCases.length === 0 ? (
          <p className="rounded-md border border-dashed border-zinc-300 px-4 py-8 text-center text-sm text-zinc-500">
            {filter !== "all" && cases.length > 0 ? (
              <>
                No {filter} cases.{" "}
                <button
                  type="button"
                  onClick={() => setFilter("all")}
                  className="underline hover:text-zinc-900"
                >
                  Show all {cases.length} case{cases.length === 1 ? "" : "s"}
                </button>
              </>
            ) : (
              "No reimbursement cases yet."
            )}
          </p>
        ) : (
          <>
          {/* NOTE: the table (md and up) and the card list (below md) render
              the same rows — keep the two in sync. */}
          <div className="hidden overflow-x-auto rounded-md border border-zinc-200 bg-white md:block">
            <table className="min-w-full divide-y divide-zinc-200 text-sm">
              <thead className="bg-zinc-50 text-left text-zinc-600">
                <tr>
                  <th className="px-3 py-2 font-medium">Person / case</th>
                  <th className="px-3 py-2 font-medium">Status</th>
                  <th className="px-3 py-2 font-medium text-right">Paid</th>
                  <th className="px-3 py-2 font-medium text-right">Repaid</th>
                  <th className="px-3 py-2 font-medium text-right">Balance</th>
                  <th className="px-3 py-2 font-medium">Due</th>
                  <th className="px-3 py-2 font-medium">Oldest activity</th>
                  <th className="px-3 py-2 font-medium">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {visibleCases.map((item) => (
                  <tr key={item.id}>
                    <td className="px-3 py-2">
                      <Link
                        href={`/reimbursements/${item.id}`}
                        className="font-medium text-zinc-900 underline"
                      >
                        {item.person}
                      </Link>
                      {item.description ? (
                        <p
                          title={item.description}
                          className="line-clamp-1 max-w-xs text-xs text-zinc-500"
                        >
                          {item.description}
                        </p>
                      ) : null}
                    </td>
                    <td className="px-3 py-2">
                      <span
                        className={`inline-flex rounded-full px-2 py-1 text-xs capitalize ${statusClass(item.status)}`}
                      >
                        {statusLabel(item.status)}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">
                      {formatCurrency(item.outlay)}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">
                      {formatCurrency(item.repaid)}
                    </td>
                    <td className="px-3 py-2 text-right font-medium tabular-nums">
                      {formatCurrency(item.balance)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 text-zinc-500">
                      {item.dueDate ?? "—"}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 text-zinc-500">
                      {item.oldestTransactionDate ?? item.createdAt.slice(0, 10)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2">
                      <Link
                        href={`/reimbursements/${item.id}#case-details`}
                        className="font-medium text-zinc-700 underline"
                      >
                        Edit details
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile card list. "Oldest activity" is omitted (visible on the
              case page). */}
          <ul className="space-y-2 md:hidden">
            {visibleCases.map((item) => (
              <li
                key={item.id}
                className="rounded-md border border-zinc-200 bg-white p-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <Link
                      href={`/reimbursements/${item.id}`}
                      className="font-medium text-zinc-900 underline"
                    >
                      {item.person}
                    </Link>
                    {item.description ? (
                      <p className="text-xs text-zinc-500">{item.description}</p>
                    ) : null}
                  </div>
                  <p className="shrink-0 text-right text-lg font-semibold tabular-nums">
                    {formatCurrency(item.balance)}
                  </p>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-500">
                  <span
                    className={`inline-flex rounded-full px-2 py-1 capitalize ${statusClass(item.status)}`}
                  >
                    {statusLabel(item.status)}
                  </span>
                  <span>Paid {formatCurrency(item.outlay)}</span>
                  <span>Repaid {formatCurrency(item.repaid)}</span>
                  {item.dueDate ? <span>Due {item.dueDate}</span> : null}
                </div>
                <Link
                  href={`/reimbursements/${item.id}#case-details`}
                  className="mt-1 inline-flex py-2 text-sm font-medium text-zinc-700 underline"
                >
                  Edit details
                </Link>
              </li>
            ))}
          </ul>
          </>
        )}
      </section>

      {/* One-time migration tooling. It disappears once no legacy rows are
          left, and would reappear if an import ever reintroduced some. */}
      {legacyCandidates.length > 0 || automaticPreview.migratableCount > 0 ? (
      <section className="space-y-3 rounded-md border border-zinc-200 bg-white p-4">
        <div>
          <h2 className="text-lg font-semibold text-zinc-900">
            Review historical Loan / Repayment rows
          </h2>
          <p className="text-sm text-zinc-500">
            Review the automatic proposals first. Each legacy spending row
            becomes a case, and a repayment is linked only when its description,
            exact outstanding amount, or a single eligible open case makes the
            match unambiguous. Anything uncertain stays here for manual review.
          </p>
        </div>
        {automaticPreview.migratableCount > 0 ? (
          <div className="space-y-3 rounded-md border border-sky-200 bg-sky-50 p-4">
            <div>
              <h3 className="font-medium text-sky-950">
                Automatic migration preview
              </h3>
              <p className="mt-1 text-sm text-sky-900">
                {automaticPreview.migratableCount} of{" "}
                {automaticPreview.candidateCount} remaining rows can be migrated
                confidently into {automaticPreview.newCaseCount} new case
                {automaticPreview.newCaseCount === 1 ? "" : "s"}
                {automaticPreview.existingCaseCount > 0
                  ? ` and ${automaticPreview.existingCaseCount} existing case${
                      automaticPreview.existingCaseCount === 1 ? "" : "s"
                    }`
                  : ""}
                . {automaticPreview.unmatchedRepaymentCount} ambiguous repayment
                {automaticPreview.unmatchedRepaymentCount === 1 ? "" : "s"}{" "}
                will remain untouched for manual review.
              </p>
              <p className="mt-1 text-xs text-sky-800">
                New case labels are inferred from the spending descriptions and
                can be renamed afterward. Rows you already migrated are ignored.
              </p>
            </div>
            <ul className="max-h-48 space-y-2 overflow-y-auto text-sm">
              {automaticPreview.proposals.map((proposal) => (
                <li
                  key={proposal.key}
                  className="rounded-md border border-sky-200 bg-white px-3 py-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-medium text-zinc-900">
                      {proposal.label}
                    </span>
                    <span className="text-xs text-zinc-500">
                      {proposal.destination === "existing"
                        ? "Existing case"
                        : "New case"}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-zinc-600">
                    {proposal.outlayAmount > 0
                      ? `${proposal.outlayDate} outlay ${formatCurrency(
                          proposal.outlayAmount,
                        )}`
                      : "No new outlay"}
                    {proposal.repaymentCount > 0
                      ? ` · ${proposal.repaymentCount} repayment${
                          proposal.repaymentCount === 1 ? "" : "s"
                        } totaling ${formatCurrency(proposal.repaymentAmount)}`
                      : " · no repayment matched"}
                    {proposal.matchReasons.length > 0
                      ? ` · ${proposal.matchReasons.join(", ")}`
                      : ""}
                  </p>
                </li>
              ))}
            </ul>
            <form
              onSubmit={(event) => {
                event.preventDefault();
                if (
                  !window.confirm(
                    `Automatically migrate ${automaticPreview.migratableCount} reviewed rows?`,
                  )
                ) {
                  return;
                }
                submitForm(
                  "/api/reimbursements/auto-migration",
                  event.currentTarget,
                  "Automatic migration completed. Ambiguous rows remain below.",
                );
              }}
            >
              <button
                type="submit"
                disabled={pending}
                className="rounded-md bg-sky-950 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
              >
                Automatically migrate {automaticPreview.migratableCount} rows
              </button>
            </form>
          </div>
        ) : null}
        {legacyCandidates.length === 0 ? (
          <p className="text-sm text-zinc-500">
            No unlinked Loan or Repayment transactions remain. You can now
            remove their old exclusions and archive the legacy categories in
            Settings.
          </p>
        ) : (
          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              submitForm(
                "/api/reimbursements/migration",
                event.currentTarget,
                "Historical transactions linked.",
              );
            }}
          >
            <div className="max-h-72 overflow-auto rounded-md border border-zinc-200">
              <table className="min-w-full divide-y divide-zinc-200 text-sm">
                <thead className="sticky top-0 bg-zinc-50 text-left text-zinc-600">
                  <tr>
                    <th className="px-3 py-2 font-medium">Select</th>
                    <th className="px-3 py-2 font-medium">Date</th>
                    <th className="px-3 py-2 font-medium">Description</th>
                    <th className="px-3 py-2 font-medium">Category</th>
                    <th className="px-3 py-2 font-medium text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {legacyCandidates.map((candidate) => (
                    <tr key={candidate.id}>
                      <td className="px-3 py-2">
                        <input
                          type="checkbox"
                          name="transactionId"
                          value={candidate.id}
                          aria-label={`Select transaction ${candidate.id}`}
                        />
                      </td>
                      <td className="whitespace-nowrap px-3 py-2">
                        {candidate.date}
                      </td>
                      <td className="px-3 py-2">
                        {candidate.description || "—"}
                      </td>
                      <td className="px-3 py-2">{candidate.category}</td>
                      <td className="px-3 py-2 text-right tabular-nums">
                        {candidate.entryType === "spending" ? "−" : "+"}
                        {formatCurrency(candidate.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-sm">
                <span className="mb-1 block text-zinc-600">Person or label</span>
                <input name="person" required className={inputClass} />
              </label>
              <label className="text-sm">
                <span className="mb-1 block text-zinc-600">
                  Case description
                </span>
                <input name="description" className={inputClass} />
              </label>
            </div>
            <button
              type="submit"
              disabled={pending}
              className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
            >
              Create case from selected rows
            </button>
          </form>
        )}
      </section>
      ) : null}

      {wizardOpen ? (
        <ReimbursementCaseWizard
          onClose={() => setWizardOpen(false)}
          onCreated={(caseId) => {
            setWizardOpen(false);
            router.push(`/reimbursements/${caseId}`);
            router.refresh();
          }}
        />
      ) : null}
    </div>
  );
}
