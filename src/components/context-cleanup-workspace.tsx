"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useCurrencyFormatter } from "@/components/currency-provider";
import type {
  ContextCleanupAssignment,
  ContextCleanupPreview,
  ContextCleanupRow,
} from "@/lib/context-cleanup";

const inputClass =
  "w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900";

type Props = {
  contexts: Array<{ id: number; name: string }>;
  sourceCategories: Array<{ name: string; transactionCount: number }>;
  targetCategories: Array<{ name: string; bucket: string }>;
  initialContextId?: number;
  initialSourceCategory?: string;
};

function targetSelect(
  row: ContextCleanupRow,
  value: string,
  targets: Array<{ name: string; bucket: string }>,
  pending: boolean,
  onChange: (category: string) => void,
) {
  return (
    <select
      aria-label={`Replacement category for ${row.description || `transaction ${row.id}`}`}
      value={value}
      disabled={pending}
      onChange={(event) => onChange(event.target.value)}
      className={inputClass}
    >
      <option value="">Leave for later</option>
      {targets.map((category) => (
        <option key={category.name} value={category.name}>
          {category.name} · {category.bucket}
        </option>
      ))}
    </select>
  );
}

function ContextPills({ row, targetName }: { row: ContextCleanupRow; targetName: string }) {
  return (
    <div className="flex flex-wrap gap-1">
      {row.contexts.map((context) => (
        <span
          key={context.id}
          className="rounded-full border border-violet-200 bg-violet-50 px-2 py-0.5 text-xs text-violet-800"
        >
          {context.name}
        </span>
      ))}
      {!row.hasTargetContext ? (
        <span className="rounded-full border border-dashed border-emerald-300 bg-emerald-50 px-2 py-0.5 text-xs text-emerald-800">
          + {targetName}
        </span>
      ) : null}
    </div>
  );
}

export function ContextCleanupWorkspace({
  contexts,
  sourceCategories,
  targetCategories,
  initialContextId,
  initialSourceCategory,
}: Props) {
  const formatCurrency = useCurrencyFormatter();
  const initialContext = contexts.find((context) => context.id === initialContextId);
  const inferredSource = sourceCategories.find(
    (category) =>
      category.name === initialSourceCategory ||
      (!initialSourceCategory && category.name === initialContext?.name),
  )?.name;
  const [contextId, setContextId] = useState(
    initialContext ? String(initialContext.id) : "",
  );
  const [sourceCategory, setSourceCategory] = useState(inferredSource ?? "");
  const [preview, setPreview] = useState<ContextCleanupPreview | null>(null);
  const [assignments, setAssignments] = useState<Record<number, string>>({});
  const [bulkCategory, setBulkCategory] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const targets = useMemo(
    () => targetCategories.filter((category) => category.name !== sourceCategory),
    [sourceCategory, targetCategories],
  );
  const selectedAssignments = useMemo(
    () =>
      Object.entries(assignments)
        .filter(([, category]) => Boolean(category))
        .map(([id, category]) => ({ id: Number(id), category })),
    [assignments],
  );

  function clearPreview() {
    setPreview(null);
    setAssignments({});
    setBulkCategory("");
    setMessage(null);
  }

  async function fetchPreview(keepMessage = false) {
    if (!contextId || !sourceCategory) return;
    setPending(true);
    setError(null);
    if (!keepMessage) setMessage(null);
    try {
      const response = await fetch("/api/context-cleanup", {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          mode: "preview",
          contextId: Number(contextId),
          sourceCategory,
        }),
      });
      const data = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        preview?: ContextCleanupPreview;
      };
      if (!response.ok || !data.ok || !data.preview) {
        setError(data.error ?? "Could not preview these transactions.");
        return;
      }
      setPreview(data.preview);
      setAssignments({});
      setBulkCategory("");
    } catch {
      setError("Could not preview these transactions. Please try again.");
    } finally {
      setPending(false);
    }
  }

  async function applyCleanup() {
    if (!preview || selectedAssignments.length === 0) return;
    if (
      !window.confirm(
        `Convert ${selectedAssignments.length} "${preview.sourceCategory}" transaction${selectedAssignments.length === 1 ? "" : "s"} and keep "${preview.context.name}" as a context?`,
      )
    ) {
      return;
    }

    setPending(true);
    setError(null);
    setMessage(null);
    try {
      const response = await fetch("/api/context-cleanup", {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          mode: "apply",
          contextId: preview.context.id,
          sourceCategory: preview.sourceCategory,
          assignments: selectedAssignments satisfies ContextCleanupAssignment[],
        }),
      });
      const data = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        result?: { converted: number };
      };
      if (!response.ok || !data.ok || !data.result) {
        setError(data.error ?? "Could not convert the selected transactions.");
        return;
      }
      setMessage(
        `${data.result.converted} transaction${data.result.converted === 1 ? "" : "s"} converted. You can undo this from the Recycle bin.`,
      );
      await fetchPreview(true);
    } catch {
      setError("Could not convert the selected transactions. Please try again.");
    } finally {
      setPending(false);
    }
  }

  function setRowCategory(id: number, category: string) {
    setAssignments((current) => ({ ...current, [id]: category }));
  }

  function applyToAll(category: string) {
    if (!preview || !category) return;
    setAssignments(
      Object.fromEntries(preview.rows.map((row) => [row.id, category])),
    );
  }

  function useSuggestions() {
    if (!preview) return;
    setAssignments((current) => ({
      ...current,
      ...Object.fromEntries(
        preview.rows
          .filter((row) => row.suggestedCategory)
          .map((row) => [row.id, row.suggestedCategory!]),
      ),
    }));
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-emerald-700">Context tools</p>
          <h1 className="mt-1 font-serif text-3xl font-semibold tracking-tight text-zinc-900">
            Clean up a former category
          </h1>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-zinc-600">
            Turn rows that still use a former category such as Vacation into
            properly categorized transactions while preserving Vacation as the
            reason they happened.
          </p>
        </div>
        <Link
          href="/recycle-bin"
          className="rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-100"
        >
          View recycle bin
        </Link>
      </div>

      {error ? (
        <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {error}
        </p>
      ) : null}
      {message ? (
        <p aria-live="polite" className="rounded-md border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
          {message}
        </p>
      ) : null}

      <section className="rounded-lg border border-zinc-200 bg-white p-4 shadow-sm sm:p-5">
        <div className="grid gap-4 md:grid-cols-[1fr_1fr_auto] md:items-end">
          <label className="text-sm font-medium text-zinc-700">
            Context to keep
            <select
              value={contextId}
              onChange={(event) => {
                const nextId = event.target.value;
                setContextId(nextId);
                const context = contexts.find((item) => String(item.id) === nextId);
                if (
                  context &&
                  sourceCategories.some((category) => category.name === context.name)
                ) {
                  setSourceCategory(context.name);
                }
                clearPreview();
              }}
              className={`${inputClass} mt-1.5`}
            >
              <option value="">Choose context</option>
              {contexts.map((context) => (
                <option key={context.id} value={context.id}>
                  {context.name}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm font-medium text-zinc-700">
            Former category
            <select
              value={sourceCategory}
              onChange={(event) => {
                setSourceCategory(event.target.value);
                clearPreview();
              }}
              className={`${inputClass} mt-1.5`}
            >
              <option value="">Choose category</option>
              {sourceCategories.map((category) => (
                <option key={category.name} value={category.name}>
                  {category.name} ({category.transactionCount})
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            disabled={pending || !contextId || !sourceCategory}
            onClick={() => fetchPreview()}
            className="rounded-md bg-zinc-900 px-5 py-2 text-sm font-semibold text-white hover:bg-zinc-800 disabled:opacity-50"
          >
            {pending && !preview ? "Loading…" : "Preview transactions"}
          </button>
        </div>
      </section>

      {!preview ? (
        <section className="grid gap-3 md:grid-cols-3">
          {[
            ["1", "Choose the old shape", "Select the context and the category it used to be."],
            ["2", "Review each row", "Use history suggestions, one category for all, or choose row by row."],
            ["3", "Apply safely", "The context and category update together and can be undone together."],
          ].map(([step, title, detail]) => (
            <div key={step} className="rounded-lg border border-zinc-200 bg-white p-4">
              <span className="grid h-7 w-7 place-items-center rounded-full bg-zinc-900 text-xs font-semibold text-white">
                {step}
              </span>
              <h2 className="mt-3 font-medium text-zinc-900">{title}</h2>
              <p className="mt-1 text-sm leading-5 text-zinc-500">{detail}</p>
            </div>
          ))}
        </section>
      ) : preview.count === 0 ? (
        <section className="rounded-lg border border-emerald-200 bg-emerald-50 p-8 text-center">
          <div className="mx-auto grid h-10 w-10 place-items-center rounded-full bg-emerald-100 text-emerald-800">
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-5 w-5">
              <path d="m5 12 4 4L19 6" />
            </svg>
          </div>
          <h2 className="mt-3 font-serif text-xl font-semibold text-emerald-900">
            This category is clear
          </h2>
          <p className="mt-1 text-sm text-emerald-800">
            No transactions still use “{preview.sourceCategory}” as their category.
          </p>
        </section>
      ) : (
        <section className="space-y-4">
          <div className="rounded-lg border border-zinc-200 bg-white p-4 shadow-sm">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <h2 className="font-serif text-xl font-semibold text-zinc-900">
                  {preview.count} transaction{preview.count === 1 ? "" : "s"} to review
                </h2>
                <p className="mt-1 text-sm text-zinc-500">
                  {formatCurrency(preview.amount)}
                  {preview.firstDate && preview.lastDate
                    ? ` · ${preview.firstDate} through ${preview.lastDate}`
                    : ""}
                  {` · ${preview.suggestedCount} history suggestion${preview.suggestedCount === 1 ? "" : "s"}`}
                </p>
              </div>
              <div className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900">
                Every converted row will keep <strong>{preview.context.name}</strong> as a context.
              </div>
            </div>

            <div className="mt-4 grid gap-3 border-t border-zinc-200 pt-4 md:grid-cols-[minmax(0,1fr)_auto_auto] md:items-end">
              <label className="text-xs font-medium text-zinc-600">
                Set one replacement for every row
                <select
                  value={bulkCategory}
                  onChange={(event) => setBulkCategory(event.target.value)}
                  className={`${inputClass} mt-1`}
                >
                  <option value="">Choose category</option>
                  {targets.map((category) => (
                    <option key={category.name} value={category.name}>
                      {category.name} · {category.bucket}
                    </option>
                  ))}
                </select>
              </label>
              <button
                type="button"
                disabled={!bulkCategory || pending}
                onClick={() => applyToAll(bulkCategory)}
                className="rounded-md border border-zinc-300 px-3 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-100 disabled:opacity-50"
              >
                Set all
              </button>
              <button
                type="button"
                disabled={preview.suggestedCount === 0 || pending}
                onClick={useSuggestions}
                className="rounded-md border border-sky-200 bg-sky-50 px-3 py-2 text-sm font-medium text-sky-900 hover:bg-sky-100 disabled:opacity-50"
              >
                Use suggestions
              </button>
            </div>
          </div>

          <div className="hidden overflow-hidden rounded-lg border border-zinc-200 bg-white md:block">
            <table className="w-full table-fixed text-left text-sm">
              <thead className="bg-zinc-50 text-xs uppercase tracking-wide text-zinc-500">
                <tr>
                  <th className="w-[15%] px-4 py-3 font-medium">Transaction</th>
                  <th className="w-[24%] px-4 py-3 font-medium">Description</th>
                  <th className="w-[19%] px-4 py-3 font-medium">Current details</th>
                  <th className="w-[18%] px-4 py-3 font-medium">Contexts</th>
                  <th className="w-[24%] px-4 py-3 font-medium">Replacement category</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200">
                {preview.rows.map((row) => (
                  <tr key={row.id} className="align-top">
                    <td className="px-4 py-4">
                      <p className="font-medium text-zinc-900">{formatCurrency(Number(row.amount))}</p>
                      <p className="mt-1 text-xs text-zinc-500">{row.date}</p>
                      <span className="mt-2 inline-flex rounded-full bg-zinc-100 px-2 py-0.5 text-xs capitalize text-zinc-600">
                        {row.entryType}
                      </span>
                    </td>
                    <td className="px-4 py-4">
                      <p className="break-words font-medium text-zinc-800">{row.description || "No description"}</p>
                      {row.suggestedCategory ? (
                        <p className="mt-2 text-xs text-sky-700">History suggests {row.suggestedCategory}</p>
                      ) : (
                        <p className="mt-2 text-xs text-zinc-400">No history suggestion</p>
                      )}
                    </td>
                    <td className="px-4 py-4 text-xs text-zinc-600">
                      <p>Category: {row.category}</p>
                      <p className="mt-1">Bucket: {row.bucket}</p>
                    </td>
                    <td className="px-4 py-4">
                      <ContextPills row={row} targetName={preview.context.name} />
                    </td>
                    <td className="px-4 py-4">
                      {targetSelect(
                        row,
                        assignments[row.id] ?? "",
                        targets,
                        pending,
                        (category) => setRowCategory(row.id, category),
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="space-y-3 md:hidden">
            {preview.rows.map((row) => (
              <article key={row.id} className="rounded-lg border border-zinc-200 bg-white p-4 shadow-sm">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="font-medium text-zinc-900">{row.description || "No description"}</h3>
                    <p className="mt-1 text-xs text-zinc-500">{row.date} · <span className="capitalize">{row.entryType}</span></p>
                  </div>
                  <p className="shrink-0 font-semibold text-zinc-900">{formatCurrency(Number(row.amount))}</p>
                </div>
                <dl className="mt-3 grid grid-cols-2 gap-2 border-t border-zinc-200 pt-3 text-xs">
                  <div><dt className="text-zinc-500">Current category</dt><dd className="mt-0.5 font-medium text-zinc-700">{row.category}</dd></div>
                  <div><dt className="text-zinc-500">Current bucket</dt><dd className="mt-0.5 font-medium text-zinc-700">{row.bucket}</dd></div>
                </dl>
                <div className="mt-3"><ContextPills row={row} targetName={preview.context.name} /></div>
                <p className={`mt-3 text-xs ${row.suggestedCategory ? "text-sky-700" : "text-zinc-400"}`}>
                  {row.suggestedCategory ? `History suggests ${row.suggestedCategory}` : "No history suggestion"}
                </p>
                <div className="mt-2">
                  {targetSelect(row, assignments[row.id] ?? "", targets, pending, (category) => setRowCategory(row.id, category))}
                </div>
              </article>
            ))}
          </div>

          <div className="sticky bottom-[calc(5rem+env(safe-area-inset-bottom))] z-20 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-zinc-300 bg-white/95 p-3 shadow-lg backdrop-blur md:bottom-3">
            <p className="text-sm text-zinc-600">
              <strong className="text-zinc-900">{selectedAssignments.length}</strong> ready · {preview.count - selectedAssignments.length} left for later
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={pending || selectedAssignments.length === 0}
                onClick={() => setAssignments({})}
                className="rounded-md border border-zinc-300 px-3 py-2 text-sm text-zinc-700 disabled:opacity-50"
              >
                Clear choices
              </button>
              <button
                type="button"
                disabled={pending || selectedAssignments.length === 0}
                onClick={applyCleanup}
                className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-semibold text-white hover:bg-zinc-800 disabled:opacity-50"
              >
                {pending ? "Converting…" : `Convert ${selectedAssignments.length}`}
              </button>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
