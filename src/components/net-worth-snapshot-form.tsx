"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import {
  BaseCurrencyNote,
  ConvertedAmountHint,
} from "@/components/base-currency-note";
import {
  useBaseCurrencySymbol,
} from "@/components/currency-provider";
import {
  NET_WORTH_ACCOUNT_TYPE_LABELS,
  isLiabilityType,
  type NetWorthAccountType,
} from "@/lib/net-worth-core";
import type { NetWorthAccount } from "@/lib/db/schema";

export type SnapshotFormAccount = {
  account: NetWorthAccount;
  amount: string;
};

export function NetWorthSnapshotForm({
  date,
  snapshotId,
  accounts,
  existingDates,
}: {
  date: string;
  snapshotId?: number;
  accounts: SnapshotFormAccount[];
  existingDates: string[];
}) {
  const router = useRouter();
  const symbol = useBaseCurrencySymbol();
  const [values, setValues] = useState(() => {
    const next: Record<number, string> = {};
    for (const row of accounts) next[row.account.id] = row.amount;
    return next;
  });
  const [snapshotDate, setSnapshotDate] = useState(date);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const replacing = useMemo(() => {
    if (!existingDates.includes(snapshotDate)) return false;
    if (!snapshotId) return true;
    return snapshotDate !== date;
  }, [date, existingDates, snapshotDate, snapshotId]);

  function update(id: number, amount: string) {
    setValues((current) => ({ ...current, [id]: amount }));
  }

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setPending(true);
    setError(null);
    try {
      const path = snapshotId
        ? `/api/net-worth/snapshots/${snapshotId}`
        : "/api/net-worth/snapshots";
      const response = await fetch(path, {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          date: snapshotDate,
          snapshotId,
          balances: accounts.map((row) => ({
            accountId: row.account.id,
            amount: values[row.account.id] ?? "0",
          })),
        }),
      });
      const data = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
      };
      if (!response.ok || !data.ok) {
        setError(data.error ?? "Could not save snapshot.");
        return;
      }
      router.push("/net-worth");
      router.refresh();
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setPending(false);
    }
  }

  if (accounts.length === 0) {
    return (
      <p className="rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
        Add at least one account before logging a snapshot, or import the Net
        Worth sheet first.
      </p>
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-6">
      {error ? (
        <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
          {error}
        </p>
      ) : null}
      <BaseCurrencyNote />
      <label className="block max-w-xs text-sm">
        <span className="mb-1 block text-zinc-600">Date</span>
        <input
          type="date"
          required
          value={snapshotDate}
          onChange={(event) => setSnapshotDate(event.target.value)}
          className="w-full rounded-md border border-zinc-300 px-3 py-2"
        />
      </label>
      {replacing ? (
        <p className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          A snapshot already exists for this date and will be replaced.
        </p>
      ) : null}

      <div className="hidden overflow-x-auto rounded-md border border-zinc-200 md:block">
        <table className="min-w-full divide-y divide-zinc-200 text-left text-sm">
          <thead className="bg-zinc-50 text-xs text-zinc-600">
            <tr>
              <th className="px-3 py-2 font-medium">Account</th>
              <th className="px-3 py-2 font-medium">Institution</th>
              <th className="px-3 py-2 font-medium">Type</th>
              <th className="px-3 py-2 text-right font-medium">
                Balance
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100">
            {accounts.map(({ account }) => (
              <tr key={account.id}>
                <td className="px-3 py-2 font-medium text-zinc-900">
                  {account.name}
                </td>
                <td className="px-3 py-2 text-zinc-600">
                  {account.institution || "—"}
                </td>
                <td className="px-3 py-2 text-zinc-600">
                  {NET_WORTH_ACCOUNT_TYPE_LABELS[account.type as NetWorthAccountType]}
                </td>
                <td className="px-3 py-2">
                  <AmountField
                    symbol={symbol}
                    value={values[account.id] ?? ""}
                    onChange={(value) => update(account.id, value)}
                    liability={isLiabilityType(account.type)}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ul className="space-y-3 md:hidden">
        {accounts.map(({ account }) => (
          <li
            key={account.id}
            className="rounded-md border border-zinc-200 bg-white p-3"
          >
            <p className="font-medium text-zinc-900">{account.name}</p>
            <p className="text-xs text-zinc-500">
              {NET_WORTH_ACCOUNT_TYPE_LABELS[account.type as NetWorthAccountType]}
              {account.institution ? ` · ${account.institution}` : ""}
            </p>
            <div className="mt-2">
              <AmountField
                symbol={symbol}
                value={values[account.id] ?? ""}
                onChange={(value) => update(account.id, value)}
                liability={isLiabilityType(account.type)}
              />
            </div>
          </li>
        ))}
      </ul>

      <div className="flex flex-wrap gap-2">
        <button
          type="submit"
          disabled={pending}
          className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
        >
          {pending ? "Saving…" : snapshotId ? "Save snapshot" : "Log snapshot"}
        </button>
        <a
          href="/net-worth"
          className="rounded-md border border-zinc-300 px-4 py-2 text-sm text-zinc-700 hover:bg-zinc-50"
        >
          Cancel
        </a>
      </div>
    </form>
  );
}

function AmountField({
  symbol,
  value,
  onChange,
  liability,
}: {
  symbol: string;
  value: string;
  onChange: (value: string) => void;
  liability: boolean;
}) {
  return (
    <div>
      <div className="flex items-center rounded-md border border-zinc-300 bg-white focus-within:border-zinc-500">
        <span className="shrink-0 py-2 pl-3 pr-1.5 text-zinc-400">{symbol}</span>
        <input
          inputMode="decimal"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder="0.00"
          aria-label={liability ? "Amount owed" : "Balance"}
          className="w-full min-w-0 flex-1 rounded-r-md bg-transparent py-2 pr-3 text-right tabular-nums text-zinc-900 outline-none"
        />
      </div>
      {liability ? (
        <p className="mt-1 text-xs text-zinc-500">Amount owed</p>
      ) : null}
      <ConvertedAmountHint amount={value} />
    </div>
  );
}
