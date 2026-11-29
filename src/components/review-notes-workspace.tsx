"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type {
  ReviewNoteSummary,
  ReviewNoteTransactionOption,
} from "@/lib/review-notes";
import { useCurrencyFormatter } from "@/components/currency-provider";
import {
  ReviewNoteWizard,
  type WizardTarget,
} from "@/components/review-note-wizard";

type Filter = "open" | "overdue" | "completed" | "all";

export function ReviewNotesWorkspace({
  notes,
  transactions,
  prefillTransactionId,
}: {
  notes: ReviewNoteSummary[];
  transactions: ReviewNoteTransactionOption[];
  prefillTransactionId?: number;
}) {
  const router = useRouter();
  const formatCurrency = useCurrencyFormatter();
  const [filter, setFilter] = useState<Filter>("open");
  // Entry lives in a step-by-step dialog rather than a permanent form, so the
  // queue itself stays the whole page. Arriving from a transaction's "add note"
  // action opens it straight away with that transaction already linked.
  const [wizard, setWizard] = useState<WizardTarget | null>(() =>
    prefillTransactionId != null
      ? { mode: "create", transactionId: prefillTransactionId }
      : null,
  );
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const open = notes.filter((note) => note.status !== "completed");
  const overdue = notes.filter((note) => note.status === "overdue");
  const completed = notes.filter((note) => note.status === "completed");
  const visible = notes.filter((note) => {
    if (filter === "all") return true;
    if (filter === "open") return note.status !== "completed";
    return note.status === filter;
  });

  async function request(url: string, formData: FormData) {
    const response = await fetch(url, {
      method: "POST",
      headers: { Accept: "application/json" },
      body: formData,
    });
    const data = (await response.json().catch(() => ({}))) as {
      ok?: boolean;
      error?: string;
    };
    if (!response.ok || !data.ok) {
      throw new Error(data.error ?? "Could not save the note.");
    }
  }

  function handleSaved() {
    setWizard(null);
    setFilter("open");
    router.refresh();
  }

  async function act(id: number, intent: "complete" | "reopen" | "delete") {
    if (intent === "delete" && !window.confirm("Delete this review note?")) return;
    setPending(`${intent}-${id}`);
    setError(null);
    const formData = new FormData();
    formData.set("intent", intent);
    try {
      await request(`/api/review-notes/${id}`, formData);
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not update note.");
    } finally {
      setPending(null);
    }
  }

  return (
    <div className="space-y-8">
      <div className="grid gap-3 sm:grid-cols-3">
        <Summary label="Open notes" value={open.length} />
        <Summary label="Overdue" value={overdue.length} alert={overdue.length > 0} />
        <Summary label="Completed" value={completed.length} />
      </div>

      {error ? (
        <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
          {error}
        </p>
      ) : null}

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-zinc-900">Review queue</h2>
            <p className="text-sm text-zinc-500">Open notes appear first, ordered by review date.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex flex-wrap gap-1 rounded-md border border-zinc-200 bg-white p-1 text-sm">
              {(["open", "overdue", "completed", "all"] as const).map((value) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setFilter(value)}
                  className={
                    filter === value
                      ? "rounded bg-zinc-900 px-3 py-1.5 capitalize text-white"
                      : "rounded px-3 py-1.5 capitalize text-zinc-600 hover:bg-zinc-50"
                  }
                >
                  {value}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setWizard({ mode: "create" })}
              className="min-h-11 rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800"
            >
              Log a note
            </button>
          </div>
        </div>

        {visible.length === 0 ? (
          <p className="rounded-md border border-dashed border-zinc-300 px-4 py-8 text-center text-sm text-zinc-500">
            No review notes in this view.
          </p>
        ) : (
          <ul className="space-y-3">
            {visible.map((note) => (
              <li
                key={note.id}
                className={`rounded-md border bg-white p-4 ${
                  note.status === "overdue" ? "border-red-200" : "border-zinc-200"
                }`}
              >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className={`font-medium ${note.status === "completed" ? "text-zinc-500 line-through" : "text-zinc-900"}`}>
                            {note.title}
                          </h3>
                          <StatusBadge status={note.status} />
                        </div>
                        {note.details ? (
                          <p className="mt-2 whitespace-pre-wrap text-sm text-zinc-600">{note.details}</p>
                        ) : null}
                        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-500">
                          {note.reviewDate ? <span>Review on {note.reviewDate}</span> : <span>No review date</span>}
                          {note.completedAt ? <span>Completed {note.completedAt.slice(0, 10)}</span> : null}
                          {note.transaction ? (
                            <Link href={`/transactions/${note.transaction.id}/edit`} className="rounded-full bg-sky-50 px-2 py-1 text-sky-900 hover:bg-sky-100">
                              {note.transaction.date} · {note.transaction.description || note.transaction.category} · {note.transaction.entryType === "spending" ? "−" : "+"}{formatCurrency(note.transaction.amount)}
                            </Link>
                          ) : null}
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => void act(note.id, note.status === "completed" ? "reopen" : "complete")}
                          disabled={pending !== null}
                          className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-900 disabled:opacity-50"
                        >
                          {pending === `${note.status === "completed" ? "reopen" : "complete"}-${note.id}`
                            ? "Saving…"
                            : note.status === "completed"
                              ? "Reopen"
                              : "Complete"}
                        </button>
                        <button type="button" onClick={() => setWizard({ mode: "edit", note })} disabled={pending !== null} className="rounded-md border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs font-medium text-zinc-700 disabled:opacity-50">
                          Edit
                        </button>
                        <button type="button" onClick={() => void act(note.id, "delete")} disabled={pending !== null} className="rounded-md border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-medium text-red-800 disabled:opacity-50">
                          Delete
                        </button>
                      </div>
                    </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {wizard ? (
        <ReviewNoteWizard
          // Remounts on target change so the wizard always starts from the
          // right values and step instead of keeping the previous note's state.
          key={wizard.mode === "edit" ? `edit-${wizard.note.id}` : "create"}
          target={wizard}
          transactions={transactions}
          onClose={() => setWizard(null)}
          onSaved={handleSaved}
        />
      ) : null}
    </div>
  );
}

function Summary({ label, value, alert = false }: { label: string; value: number; alert?: boolean }) {
  return (
    <div className={`rounded-md border bg-white px-4 py-3 ${alert ? "border-red-200" : "border-zinc-200"}`}>
      <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">{label}</p>
      <p className={`mt-1 text-2xl font-semibold tabular-nums ${alert ? "text-red-800" : "text-zinc-900"}`}>{value}</p>
    </div>
  );
}

function StatusBadge({ status }: { status: ReviewNoteSummary["status"] }) {
  const className =
    status === "completed"
      ? "bg-emerald-50 text-emerald-900"
      : status === "overdue"
        ? "bg-red-50 text-red-800"
        : "bg-amber-50 text-amber-900";
  return <span className={`rounded-full px-2 py-0.5 text-xs font-medium capitalize ${className}`}>{status}</span>;
}
