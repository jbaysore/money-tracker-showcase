"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type {
  PersonalDebtCaseSummary,
  PersonalDebtStatus,
} from "@/lib/personal-debts";
import { useCurrencyFormatter } from "@/components/currency-provider";
import { PersonalDebtWizard } from "@/components/personal-debt-wizard";

function statusClass(status: PersonalDebtStatus) {
  if (status === "settled") return "bg-emerald-50 text-emerald-900";
  if (status === "overpaid") return "bg-amber-50 text-amber-900";
  if (status === "forgiven") return "bg-zinc-100 text-zinc-600";
  return "bg-rose-50 text-rose-900";
}

export function PersonalDebtWorkspace({
  cases,
  today,
}: {
  cases: PersonalDebtCaseSummary[];
  today: string;
}) {
  const router = useRouter();
  const formatCurrency = useCurrencyFormatter();
  const [filter, setFilter] = useState<"open" | "closed" | "all">("open");
  // Entry lives in a step-by-step dialog rather than a permanent form, so this
  // page stays the list of debts.
  const [wizardOpen, setWizardOpen] = useState(false);

  const open = cases.filter((item) =>
    ["outstanding", "partial", "overpaid"].includes(item.status),
  );
  const total = cases
    .filter((item) => item.status !== "forgiven")
    .reduce((sum, item) => sum + Math.max(item.balance, 0), 0);
  const overdue = open.filter(
    (item) => item.dueDate && item.dueDate < today,
  );
  const visible = cases.filter((item) => {
    if (filter === "all") return true;
    if (filter === "closed") return item.status === "settled" || item.status === "forgiven";
    return open.some((openItem) => openItem.id === item.id);
  });

  function handleCreated(caseId: number) {
    setWizardOpen(false);
    router.push(`/personal-debts/${caseId}`);
    router.refresh();
  }

  return (
    <div className="space-y-8">
      <div className="grid gap-3 sm:grid-cols-3">
        <Summary label="I owe" value={formatCurrency(total)} />
        <Summary label="Open debts" value={String(open.length)} />
        <Summary label="Overdue" value={String(overdue.length)} tone={overdue.length ? "rose" : "zinc"} />
      </div>

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-zinc-900">Personal debts</h2>
            <p className="text-sm text-zinc-500">
              Balances start from the amount entered and fall as spending transactions are linked as repayments.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex gap-1 rounded-md border border-zinc-200 bg-white p-1 text-sm">
              {/* Real casing in the markup: CSS capitalize leaves the accessible
                  name lowercase. */}
              {(
                [
                  { value: "open", label: "Open" },
                  { value: "closed", label: "Closed" },
                  { value: "all", label: "All" },
                ] as const
              ).map(({ value, label }) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={filter === value}
                  onClick={() => setFilter(value)}
                  className={filter === value ? "rounded bg-zinc-900 px-3 py-1.5 text-white" : "rounded px-3 py-1.5 text-zinc-600"}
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
              Log a debt
            </button>
          </div>
        </div>

        {visible.length === 0 ? (
          <p className="rounded-md border border-dashed border-zinc-300 px-4 py-8 text-center text-sm text-zinc-500">
            {filter !== "all" && cases.length > 0 ? (
              <>
                No {filter} debts.{" "}
                <button
                  type="button"
                  onClick={() => setFilter("all")}
                  className="underline hover:text-zinc-900"
                >
                  Show all {cases.length} debt{cases.length === 1 ? "" : "s"}
                </button>
              </>
            ) : (
              "No personal debts yet."
            )}
          </p>
        ) : (
          <>
          <div className="hidden overflow-x-auto rounded-md border border-zinc-200 bg-white md:block">
            <table className="min-w-full divide-y divide-zinc-200 text-sm">
              <thead className="bg-zinc-50 text-left text-zinc-600">
                <tr>
                  <th className="px-3 py-2 font-medium">Person / debt</th>
                  <th className="px-3 py-2 font-medium">Status</th>
                  <th className="px-3 py-2 text-right font-medium">Original</th>
                  <th className="px-3 py-2 text-right font-medium">Repaid</th>
                  <th className="px-3 py-2 text-right font-medium">Balance</th>
                  <th className="px-3 py-2 font-medium">Due</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {visible.map((item) => (
                  <tr key={item.id}>
                    <td className="px-3 py-2">
                      <Link href={`/personal-debts/${item.id}`} className="font-medium text-zinc-900 underline">
                        {item.creditor}
                      </Link>
                      {item.description ? <p className="text-xs text-zinc-500">{item.description}</p> : null}
                    </td>
                    <td className="px-3 py-2">
                      <span className={`inline-flex rounded-full px-2 py-1 text-xs capitalize ${statusClass(item.status)}`}>
                        {item.status}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">{formatCurrency(item.originalAmount)}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{formatCurrency(item.repaid)}</td>
                    <td className="px-3 py-2 text-right font-medium tabular-nums">{formatCurrency(item.balance)}</td>
                    <td className="whitespace-nowrap px-3 py-2 text-zinc-500">{item.dueDate ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className="space-y-2 md:hidden">
            {visible.map((item) => (
              <li key={item.id} className="rounded-md border border-zinc-200 bg-white p-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <Link href={`/personal-debts/${item.id}`} className="font-medium text-zinc-900 underline">
                      {item.creditor}
                    </Link>
                    <p className="truncate text-xs text-zinc-500">{item.description || "Personal debt"}</p>
                  </div>
                  <p className="shrink-0 text-lg font-semibold tabular-nums">{formatCurrency(item.balance)}</p>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-zinc-500">
                  <span className={`inline-flex rounded-full px-2 py-1 capitalize ${statusClass(item.status)}`}>{item.status}</span>
                  <span>Original {formatCurrency(item.originalAmount)}</span>
                  <span>Repaid {formatCurrency(item.repaid)}</span>
                  {item.dueDate ? <span>Due {item.dueDate}</span> : null}
                </div>
              </li>
            ))}
          </ul>
          </>
        )}
      </section>

      {wizardOpen ? (
        <PersonalDebtWizard
          onClose={() => setWizardOpen(false)}
          onCreated={handleCreated}
        />
      ) : null}
    </div>
  );
}

function Summary({ label, value, tone = "zinc" }: { label: string; value: string; tone?: "zinc" | "rose" }) {
  return (
    <div className={`rounded-md border bg-white px-4 py-3 ${tone === "rose" ? "border-rose-200" : "border-zinc-200"}`}>
      <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">{label}</p>
      <p className={`mt-1 text-2xl font-semibold tabular-nums ${tone === "rose" ? "text-rose-900" : "text-zinc-900"}`}>{value}</p>
    </div>
  );
}
