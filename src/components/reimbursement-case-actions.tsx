"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

const inputClass =
  "w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900";

export function ReimbursementCaseActions({
  id,
  person,
  description,
  dueDate,
  notes,
  settled,
  writtenOff,
  hasAllocations,
}: {
  id: number;
  person: string;
  description: string;
  dueDate: string | null;
  notes: string;
  settled: boolean;
  writtenOff: boolean;
  hasAllocations: boolean;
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
      const response = await fetch(`/api/reimbursements/cases/${id}`, {
        method: "POST",
        headers: { Accept: "application/json" },
        body,
      });
      const data = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
      };
      if (!response.ok || !data.ok) {
        setError(data.error ?? "Could not update case.");
        return;
      }
      if (leave) {
        router.push("/reimbursements");
        router.refresh();
        return;
      }
      setMessage(success);
      router.refresh();
    } catch {
      setError("Could not update case. Please try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <section
      id="case-details"
      className="scroll-mt-6 space-y-4 rounded-md border border-zinc-200 bg-white p-4"
    >
      <div>
        <h2 className="text-lg font-semibold text-zinc-900">
          {settled ? "Edit settled case" : "Case details"}
        </h2>
        {settled ? (
          <p className="mt-1 text-sm text-zinc-500">
            You can change these details after settlement. Status and balance
            continue to be calculated from the linked transactions.
          </p>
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
      <form
        className="grid gap-3 sm:grid-cols-2"
        onSubmit={(event) => {
          event.preventDefault();
          submit(new FormData(event.currentTarget), "Case details saved.");
        }}
      >
        <input type="hidden" name="intent" value="update" />
        <label className="text-sm">
          <span className="mb-1 block text-zinc-600">Person or label</span>
          <input
            name="person"
            required
            maxLength={120}
            defaultValue={person}
            className={inputClass}
          />
        </label>
        <label className="text-sm">
          <span className="mb-1 block text-zinc-600">Description</span>
          <input
            name="description"
            maxLength={240}
            defaultValue={description}
            className={inputClass}
          />
        </label>
        <label className="text-sm">
          <span className="mb-1 block text-zinc-600">Due date</span>
          <input
            type="date"
            name="dueDate"
            defaultValue={dueDate ?? ""}
            className={inputClass}
          />
        </label>
        <label className="text-sm">
          <span className="mb-1 block text-zinc-600">Notes</span>
          <input
            name="notes"
            maxLength={1000}
            defaultValue={notes}
            className={inputClass}
          />
        </label>
        <button
          type="submit"
          disabled={pending}
          className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50 sm:col-span-2 sm:justify-self-start"
        >
          Save details
        </button>
      </form>

      <div className="flex flex-wrap gap-3 border-t border-zinc-200 pt-4">
        <button
          type="button"
          disabled={pending}
          onClick={() => {
            const body = new FormData();
            body.set("intent", writtenOff ? "reopen" : "write-off");
            submit(
              body,
              writtenOff ? "Case reopened." : "Remaining balance written off.",
            );
          }}
          className="rounded-md border border-zinc-300 px-3 py-1.5 text-sm text-zinc-700 disabled:opacity-50"
        >
          {writtenOff ? "Reopen case" : "Write off remaining balance"}
        </button>
        {!hasAllocations ? (
          <button
            type="button"
            disabled={pending}
            onClick={() => {
              if (!window.confirm("Delete this empty reimbursement case?")) return;
              const body = new FormData();
              body.set("intent", "delete");
              submit(body, "Case deleted.", true);
            }}
            className="rounded-md border border-red-200 px-3 py-1.5 text-sm text-red-800 disabled:opacity-50"
          >
            Delete empty case
          </button>
        ) : null}
      </div>
    </section>
  );
}
