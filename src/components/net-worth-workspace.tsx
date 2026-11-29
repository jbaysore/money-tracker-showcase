"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { useCurrencyFormatter, useCurrencySettings } from "@/components/currency-provider";
import { NetWorthAccountsManager } from "@/components/net-worth-accounts-manager";
import { NetWorthTrendChart } from "@/components/net-worth-trend-chart";
import { percentageLabel, signedMoney } from "@/components/reports/format";
import { compareAmounts } from "@/lib/comparisons";
import { createPercentageFormatter } from "@/lib/currency";
import {
  NET_WORTH_ACCOUNT_TYPE_LABELS,
  isLiabilityType,
  type NetWorthSnapshotView,
} from "@/lib/net-worth-core";
import type { NetWorthAccount } from "@/lib/db/schema";

export function NetWorthWorkspace({
  snapshots,
  accounts,
}: {
  snapshots: NetWorthSnapshotView[];
  accounts: NetWorthAccount[];
}) {
  const router = useRouter();
  const formatMoney = useCurrencyFormatter();
  const { settings } = useCurrencySettings();
  const formatPercentage = useMemo(
    () => createPercentageFormatter(settings),
    [settings],
  );
  const [error, setError] = useState<string | null>(null);
  const [pendingId, setPendingId] = useState<number | null>(null);
  const latest = snapshots[0] ?? null;
  const previous = snapshots[1] ?? null;
  const comparison = latest
    ? compareAmounts(latest.totals.netWorth, previous?.totals.netWorth ?? 0)
    : null;

  async function deleteSnapshot(id: number) {
    if (!window.confirm("Delete this snapshot? This cannot be undone.")) return;
    setPendingId(id);
    setError(null);
    try {
      const response = await fetch(`/api/net-worth/snapshots/${id}`, {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ intent: "delete" }),
      });
      const data = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
      };
      if (!response.ok || !data.ok) {
        setError(data.error ?? "Could not delete snapshot.");
        return;
      }
      router.refresh();
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setPendingId(null);
    }
  }

  return (
    <div className="space-y-8">
      {error ? (
        <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
          {error}
        </p>
      ) : null}

      {latest ? (
        <div className="grid gap-3 sm:grid-cols-3">
          <Summary
            label="Net worth"
            value={formatMoney(latest.totals.netWorth)}
            hint={
              comparison && previous
                ? `${signedMoney(comparison.change, formatMoney)} · ${percentageLabel(comparison, formatPercentage)} vs ${previous.date}`
                : `as of ${latest.date}`
            }
          />
          <Summary
            label="Assets"
            value={formatMoney(latest.totals.assets)}
            hint={`${latest.balances.filter((line) => !isLiabilityType(line.type)).length} accounts`}
          />
          <Summary
            label="Liabilities"
            value={formatMoney(latest.totals.liabilities)}
            hint="Stored as negative balances"
          />
        </div>
      ) : (
        <div className="rounded-md border border-zinc-200 bg-white px-4 py-6 text-sm text-zinc-600">
          <p>
            No snapshots yet. Import the Net Worth history sheet, or add
            accounts and log the first one here.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Link
              href="/import"
              className="rounded-md bg-zinc-900 px-3 py-1.5 text-sm font-medium text-white"
            >
              Import from Excel
            </Link>
          </div>
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        <Link
          href="/net-worth/new"
          className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800"
        >
          Log a snapshot
        </Link>
        <Link
          href="/import"
          className="rounded-md border border-zinc-300 px-4 py-2 text-sm text-zinc-700 hover:bg-zinc-50"
        >
          Import history
        </Link>
      </div>

      <NetWorthTrendChart
        points={[...snapshots].reverse().map((snapshot) => ({
          date: snapshot.date,
          ...snapshot.totals,
        }))}
        formatMoney={formatMoney}
      />

      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-zinc-900">Snapshots</h2>
        {snapshots.length === 0 ? (
          <p className="text-sm text-zinc-500">None yet.</p>
        ) : (
          <ul className="space-y-2">
            {snapshots.map((snapshot) => (
              <li
                key={snapshot.id}
                className="rounded-md border border-zinc-200 bg-white"
              >
                <details>
                  <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2 px-4 py-3">
                    <span className="font-medium tabular-nums text-zinc-900">
                      {snapshot.date}
                    </span>
                    <span className="text-sm tabular-nums text-zinc-600">
                      {formatMoney(snapshot.totals.netWorth)}
                    </span>
                  </summary>
                  <div className="space-y-3 border-t border-zinc-200 px-4 py-3">
                    <p className="text-sm text-zinc-500">
                      Assets {formatMoney(snapshot.totals.assets)} ·
                      liabilities {formatMoney(snapshot.totals.liabilities)}
                    </p>
                    <div className="hidden overflow-x-auto md:block">
                      <table className="min-w-full divide-y divide-zinc-200 text-left text-sm">
                        <thead className="text-xs text-zinc-500">
                          <tr>
                            <th className="py-1.5 font-medium">Account</th>
                            <th className="py-1.5 font-medium">Type</th>
                            <th className="py-1.5 text-right font-medium">
                              Balance
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-zinc-100">
                          {snapshot.balances.map((line) => (
                            <tr key={line.accountId}>
                              <td className="py-1.5">
                                {line.name}
                                {line.institution ? (
                                  <span className="text-zinc-500">
                                    {" "}
                                    · {line.institution}
                                  </span>
                                ) : null}
                              </td>
                              <td className="py-1.5 text-zinc-600">
                                {NET_WORTH_ACCOUNT_TYPE_LABELS[line.type]}
                              </td>
                              <td className="py-1.5 text-right tabular-nums">
                                {formatMoney(line.amount)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <ul className="space-y-2 md:hidden">
                      {snapshot.balances.map((line) => (
                        <li
                          key={line.accountId}
                          className="flex items-start justify-between gap-3 text-sm"
                        >
                          <div>
                            <p className="font-medium text-zinc-900">
                              {line.name}
                            </p>
                            <p className="text-xs text-zinc-500">
                              {NET_WORTH_ACCOUNT_TYPE_LABELS[line.type]}
                              {line.institution
                                ? ` · ${line.institution}`
                                : ""}
                            </p>
                          </div>
                          <p className="tabular-nums">
                            {formatMoney(line.amount)}
                          </p>
                        </li>
                      ))}
                    </ul>
                    <div className="flex flex-wrap gap-2">
                      <Link
                        href={`/net-worth/${snapshot.id}/edit`}
                        className="rounded-md border border-zinc-300 px-3 py-1.5 text-sm text-zinc-700 hover:bg-zinc-50"
                      >
                        Edit
                      </Link>
                      <button
                        type="button"
                        disabled={pendingId === snapshot.id}
                        onClick={() => void deleteSnapshot(snapshot.id)}
                        className="rounded-md border border-red-200 px-3 py-1.5 text-sm text-red-800 disabled:opacity-50"
                      >
                        {pendingId === snapshot.id ? "Deleting…" : "Delete"}
                      </button>
                    </div>
                  </div>
                </details>
              </li>
            ))}
          </ul>
        )}
      </section>

      <NetWorthAccountsManager accounts={accounts} />
    </div>
  );
}

function Summary({
  label,
  value,
  hint,
}: {
  label: string;
  value: string;
  hint: string;
}) {
  return (
    <section className="rounded-md border border-zinc-200 bg-white px-4 py-3">
      <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">
        {label}
      </p>
      <p className="mt-1 text-2xl font-semibold tabular-nums text-zinc-900">
        {value}
      </p>
      <p className="mt-1 text-sm text-zinc-500">{hint}</p>
    </section>
  );
}
