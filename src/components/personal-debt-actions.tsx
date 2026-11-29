"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { BaseCurrencyNote } from "@/components/base-currency-note";

const inputClass =
  "w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900";

export function PersonalDebtActions({
  id,
  creditor,
  description,
  originalAmount,
  dueDate,
  notes,
  forgiven,
  hasPayments,
}: {
  id: number;
  creditor: string;
  description: string;
  originalAmount: number;
  dueDate: string | null;
  notes: string;
  forgiven: boolean;
  hasPayments: boolean;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function submit(body: FormData, success: string, leave = false) {
    setPending(true);
    setError(null);
    setMessage(null);
    try {
      const response = await fetch(`/api/personal-debts/cases/${id}`, {
        method: "POST",
        headers: { Accept: "application/json" },
        body,
      });
      const data = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
      };
      if (!response.ok || !data.ok) {
        setError(data.error ?? "Could not update debt.");
        return;
      }
      if (leave) router.push("/personal-debts");
      else {
        setMessage(success);
        router.refresh();
      }
    } catch {
      setError("Could not update debt. Please try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <section id="debt-details" className="space-y-3 rounded-md border border-zinc-200 bg-white p-4">
      <h2 className="text-lg font-semibold text-zinc-900">Debt details</h2>
      <BaseCurrencyNote />
      {error ? <p className="text-sm text-red-700">{error}</p> : null}
      {message ? <p className="text-sm text-emerald-800">{message}</p> : null}
      <form
        className="grid gap-3 sm:grid-cols-2"
        onSubmit={(event) => {
          event.preventDefault();
          void submit(new FormData(event.currentTarget), "Debt updated.");
        }}
      >
        <label className="text-sm">
          <span className="mb-1 block text-zinc-600">Person or creditor</span>
          <input name="creditor" required maxLength={120} defaultValue={creditor} className={inputClass} />
        </label>
        <label className="text-sm">
          <span className="mb-1 block text-zinc-600">Original amount</span>
          <input name="originalAmount" required inputMode="decimal" defaultValue={originalAmount.toFixed(2)} className={inputClass} />
        </label>
        <label className="text-sm">
          <span className="mb-1 block text-zinc-600">What it was for</span>
          <input name="description" maxLength={240} defaultValue={description} className={inputClass} />
        </label>
        <label className="text-sm">
          <span className="mb-1 block text-zinc-600">Due date</span>
          <input type="date" name="dueDate" defaultValue={dueDate ?? ""} className={inputClass} />
        </label>
        <label className="text-sm sm:col-span-2">
          <span className="mb-1 block text-zinc-600">Notes</span>
          <textarea name="notes" maxLength={1000} rows={3} defaultValue={notes} className={inputClass} />
        </label>
        <button type="submit" disabled={pending} className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50 sm:col-span-2 sm:justify-self-start">
          Save details
        </button>
      </form>
      <div className="flex flex-wrap gap-2 border-t border-zinc-200 pt-3">
        <button
          type="button"
          disabled={pending}
          onClick={() => {
            const body = new FormData();
            body.set("intent", forgiven ? "reopen" : "forgive");
            void submit(body, forgiven ? "Debt reopened." : "Remaining balance forgiven.");
          }}
          className="rounded-md border border-zinc-300 px-3 py-1.5 text-sm text-zinc-700 disabled:opacity-50"
        >
          {forgiven ? "Reopen debt" : "Mark remaining balance forgiven"}
        </button>
        {!hasPayments ? (
          <button
            type="button"
            disabled={pending}
            onClick={() => {
              if (!window.confirm("Delete this personal debt?")) return;
              const body = new FormData();
              body.set("intent", "delete");
              void submit(body, "Debt deleted.", true);
            }}
            className="rounded-md border border-red-200 bg-red-50 px-3 py-1.5 text-sm text-red-800 disabled:opacity-50"
          >
            Delete debt
          </button>
        ) : null}
      </div>
    </section>
  );
}
