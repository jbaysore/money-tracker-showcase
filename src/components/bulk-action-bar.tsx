"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useTransactionSelection } from "@/components/transaction-selection";
import type { ContextOption } from "@/lib/contexts";

type EditMode =
  | "recategorize"
  | "set-bucket"
  | "add-context"
  | "remove-context"
  | "replace-contexts";

const barButton =
  "rounded-md border border-zinc-300 px-3 py-1.5 text-sm text-zinc-700 hover:bg-zinc-50 disabled:opacity-50";

export function BulkActionBar({
  categoryOptions,
  bucketOptions,
  contexts,
}: {
  categoryOptions: string[];
  bucketOptions: string[];
  contexts: ContextOption[];
}) {
  const router = useRouter();
  const { ids, count, clear } = useTransactionSelection();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<EditMode | null>(null);
  const [value, setValue] = useState("");

  if (count === 0) return null;

  async function run(action: string, actionValue?: string) {
    setPending(true);
    setError(null);
    try {
      const body = new FormData();
      body.set("action", action);
      ids.forEach((id) => body.append("ids", String(id)));
      if (actionValue != null) body.set("value", actionValue);
      const res = await fetch("/api/transactions/bulk", {
        method: "POST",
        headers: { Accept: "application/json" },
        body,
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setError(data.error ?? "Could not apply the change.");
        return;
      }
      clear();
      setMode(null);
      setValue("");
      router.refresh();
    } catch {
      setError("Could not apply the change. Please try again.");
    } finally {
      setPending(false);
    }
  }

  const label = count === 1 ? "1 selected" : `${count} selected`;

  return (
    // top-16 keeps the bar clear of the sticky app header, which would
    // otherwise cover its first row once the page scrolls.
    <div className="sticky top-16 z-10 space-y-2 rounded-md border border-zinc-300 bg-white p-3 shadow-sm">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-medium text-zinc-900">{label}</span>

        {mode === null ? (
          <>
            <button
              type="button"
              className={barButton}
              disabled={pending}
              onClick={() => {
                setMode("recategorize");
                setValue("");
                setError(null);
              }}
            >
              Recategorize
            </button>
            <button
              type="button"
              className={barButton}
              disabled={pending}
              onClick={() => {
                setMode("set-bucket");
                setValue("");
                setError(null);
              }}
            >
              Change bucket
            </button>
            <button
              type="button"
              className={barButton}
              disabled={pending}
              onClick={() => {
                setMode("add-context");
                setValue("");
                setError(null);
              }}
            >
              Add context
            </button>
            <button
              type="button"
              className={barButton}
              disabled={pending}
              onClick={() => {
                setMode("remove-context");
                setValue("");
                setError(null);
              }}
            >
              Remove context
            </button>
            <button
              type="button"
              className={barButton}
              disabled={pending}
              onClick={() => {
                setMode("replace-contexts");
                setValue("");
                setError(null);
              }}
            >
              Replace contexts
            </button>
            <button
              type="button"
              className={barButton}
              disabled={pending}
              onClick={() => void run("clear-contexts")}
            >
              Clear contexts
            </button>
            <button
              type="button"
              className={barButton}
              disabled={pending}
              onClick={() => void run("review")}
            >
              Mark reviewed
            </button>
            <button
              type="button"
              className={barButton}
              disabled={pending}
              onClick={() => void run("unreview")}
            >
              Mark unreviewed
            </button>
            <button
              type="button"
              className="rounded-md border border-red-200 bg-red-50 px-3 py-1.5 text-sm font-medium text-red-700 hover:bg-red-100 disabled:opacity-50"
              disabled={pending}
              onClick={() => {
                if (
                  window.confirm(
                    `Delete ${count} transaction${count === 1 ? "" : "s"}? You can restore them from the Recycle bin.`,
                  )
                ) {
                  void run("delete");
                }
              }}
            >
              Delete
            </button>
            <button
              type="button"
              className="ml-auto text-sm text-zinc-500 underline hover:text-zinc-900"
              onClick={clear}
            >
              Clear
            </button>
          </>
        ) : (
          <form
            className="flex flex-1 flex-wrap items-center gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              if (value.trim()) void run(mode, value.trim());
            }}
          >
            {mode === "recategorize" || mode === "set-bucket" ? (
              <input
                type="text"
                value={value}
                list={mode === "recategorize" ? "bulk-cat-opts" : "bulk-buk-opts"}
                placeholder={mode === "recategorize" ? "New category" : "New bucket"}
                aria-label={
                  mode === "recategorize" ? "New category" : "New bucket"
                }
                autoFocus
                disabled={pending}
                onChange={(event) => setValue(event.target.value)}
                className="min-w-48 flex-1 rounded-md border border-zinc-300 px-2 py-1.5 text-sm"
              />
            ) : (
              <select
                value={value}
                aria-label={
                  mode === "remove-context"
                    ? "Context to remove"
                    : mode === "replace-contexts"
                      ? "Context to replace with"
                      : "Context to add"
                }
                autoFocus
                disabled={pending}
                onChange={(event) => setValue(event.target.value)}
                className="min-w-48 flex-1 rounded-md border border-zinc-300 px-2 py-1.5 text-sm"
              >
                <option value="">Choose a context</option>
                {contexts
                  .filter((context) => !context.archived || mode === "remove-context")
                  .map((context) => (
                    <option key={context.id} value={context.id}>
                      {context.name}{context.archived ? " (archived)" : ""}
                    </option>
                  ))}
              </select>
            )}
            <datalist id="bulk-cat-opts">
              {categoryOptions.map((option) => (
                <option key={option} value={option} />
              ))}
            </datalist>
            <datalist id="bulk-buk-opts">
              {bucketOptions.map((option) => (
                <option key={option} value={option} />
              ))}
            </datalist>
            <button
              type="submit"
              className="rounded-md bg-zinc-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-zinc-800 disabled:opacity-50"
              disabled={pending || !value.trim()}
            >
              {pending ? "Applying…" : `Apply to ${count}`}
            </button>
            <button
              type="button"
              className={barButton}
              disabled={pending}
              onClick={() => {
                setMode(null);
                setValue("");
                setError(null);
              }}
            >
              Cancel
            </button>
          </form>
        )}
      </div>
      {error ? <p className="text-sm text-red-700">{error}</p> : null}
    </div>
  );
}
