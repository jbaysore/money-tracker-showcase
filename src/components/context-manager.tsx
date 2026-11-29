"use client";

import { useState } from "react";
import type { ManagedContext } from "@/lib/contexts";

const inputClass =
  "w-full rounded-md border border-zinc-300 bg-white px-2 py-1.5 text-sm text-zinc-900";

export function ContextManager({
  contexts,
  onChanged,
}: {
  contexts: ManagedContext[];
  onChanged: () => void;
}) {
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const selected = contexts.find((context) => context.id === selectedId) ?? null;
  const mergeTargets = contexts.filter(
    (context) => !context.archived && context.id !== selected?.id,
  );

  async function action(values: Record<string, string>, success?: string) {
    setPending(true);
    setMessage(null);
    setError(null);
    const body = new FormData();
    Object.entries(values).forEach(([key, value]) => body.set(key, value));
    try {
      const response = await fetch("/api/settings/contexts", {
        method: "POST",
        headers: { Accept: "application/json" },
        body,
      });
      const data = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
      };
      if (!response.ok || !data.ok) {
        setError(data.error ?? "Could not save the change.");
        return null;
      }
      if (success) setMessage(success);
      return data;
    } catch {
      setError("Could not save the change. Please try again.");
      return null;
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="space-y-5">
      <p className="text-sm text-zinc-600">
        Contexts explain why or for whom spending happened. Transactions can
        carry several contexts; archived contexts remain in history.
      </p>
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
        className="flex gap-2 rounded-md border border-zinc-200 bg-zinc-50 p-3"
        onSubmit={async (event) => {
          event.preventDefault();
          const form = event.currentTarget;
          const data = new FormData(form);
          const saved = await action(
            { intent: "create", name: String(data.get("name") ?? "") },
            "Context created.",
          );
          if (saved) {
            form.reset();
            onChanged();
          }
        }}
      >
        <input
          name="name"
          required
          maxLength={120}
          placeholder="New context (for example, Vacation)"
          className={inputClass}
        />
        <button
          type="submit"
          disabled={pending}
          className="rounded-md bg-zinc-900 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-50"
        >
          Create
        </button>
      </form>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
        <div className="max-h-72 space-y-1 overflow-y-auto rounded-md border border-zinc-200 p-2">
          {contexts.length === 0 ? (
            <p className="px-2 py-5 text-center text-sm text-zinc-500">
              No contexts yet.
            </p>
          ) : (
            contexts.map((context) => (
              <button
                key={context.id}
                type="button"
                onClick={() => {
                  setSelectedId(context.id);
                }}
                className={
                  selected?.id === context.id
                    ? "flex w-full items-center justify-between gap-2 rounded-md bg-zinc-900 px-2 py-2 text-left text-sm text-white"
                    : "flex w-full items-center justify-between gap-2 rounded-md px-2 py-2 text-left text-sm text-zinc-700 hover:bg-zinc-100"
                }
              >
                <span>
                  {context.name}
                  {context.archived ? " (archived)" : ""}
                </span>
                <span className="text-xs opacity-70">
                  {context.transactionCount}
                </span>
              </button>
            ))
          )}
        </div>

        {selected ? (
          <div className="space-y-4 rounded-md border border-zinc-200 p-3">
            <div>
              <h4 className="font-medium text-zinc-900">{selected.name}</h4>
              <p className="text-xs text-zinc-500">
                {selected.transactionCount} transactions · {selected.templateCount}{" "}
                templates
              </p>
            </div>
            <form
              className="space-y-2 border-t border-zinc-200 pt-3"
              onSubmit={async (event) => {
                event.preventDefault();
                const name = String(new FormData(event.currentTarget).get("name") ?? "");
                const saved = await action(
                  { intent: "rename", id: String(selected.id), name },
                  "Context renamed.",
                );
                if (saved) onChanged();
              }}
            >
              <label className="block text-xs font-medium text-zinc-600">
                Rename context
              </label>
              <div className="flex gap-2">
                <input
                  name="name"
                  required
                  maxLength={120}
                  defaultValue={selected.name}
                  className={inputClass}
                />
                <button
                  type="submit"
                  disabled={pending}
                  className="rounded-md border border-zinc-300 px-3 py-1.5 text-sm disabled:opacity-50"
                >
                  Rename
                </button>
              </div>
            </form>

            <form
              className="space-y-2 border-t border-zinc-200 pt-3"
              onSubmit={async (event) => {
                event.preventDefault();
                const targetId = String(
                  new FormData(event.currentTarget).get("targetId") ?? "",
                );
                if (!window.confirm(`Merge "${selected.name}" into the selected context?`)) return;
                const saved = await action(
                  { intent: "merge", id: String(selected.id), targetId },
                  "Contexts merged.",
                );
                if (saved) {
                  setSelectedId(Number(targetId));
                  onChanged();
                }
              }}
            >
              <label className="block text-xs font-medium text-zinc-600">
                Merge into another context
              </label>
              <div className="flex gap-2">
                <select name="targetId" required defaultValue="" className={inputClass}>
                  <option value="" disabled>
                    Choose target
                  </option>
                  {mergeTargets.map((context) => (
                    <option key={context.id} value={context.id}>
                      {context.name}
                    </option>
                  ))}
                </select>
                <button
                  type="submit"
                  disabled={pending || mergeTargets.length === 0}
                  className="rounded-md border border-red-200 px-3 py-1.5 text-sm text-red-800 disabled:opacity-50"
                >
                  Merge
                </button>
              </div>
            </form>

            <button
              type="button"
              disabled={pending}
              onClick={async () => {
                if (
                  !selected.archived &&
                  !window.confirm(`Archive context "${selected.name}"?`)
                ) {
                  return;
                }
                const saved = await action(
                  {
                    intent: selected.archived ? "restore" : "archive",
                    id: String(selected.id),
                  },
                  selected.archived ? "Context restored." : "Context archived.",
                );
                if (saved) onChanged();
              }}
              className="border-t border-zinc-200 pt-3 text-sm text-zinc-600 underline disabled:opacity-50"
            >
              {selected.archived ? "Restore context" : "Archive context"}
            </button>

            {!selected.archived ? (
              <div className="space-y-3 border-t border-zinc-200 pt-3">
                <div>
                  <h5 className="text-sm font-medium text-zinc-800">
                    Clean up a former category
                  </h5>
                  <p className="text-xs text-zinc-500">
                    Move old rows out of a category such as {selected.name}
                    while keeping this context. Review and recategorize each
                    transaction in a dedicated workspace.
                  </p>
                </div>
                <a
                  href={`/context-cleanup?contextId=${selected.id}&category=${encodeURIComponent(selected.name)}`}
                  className="inline-flex rounded-md bg-zinc-900 px-3 py-2 text-sm font-medium text-white hover:bg-zinc-800"
                >
                  Open cleanup tool
                </a>
              </div>
            ) : null}
          </div>
        ) : (
          <p className="rounded-md border border-dashed border-zinc-300 px-4 py-8 text-center text-sm text-zinc-500">
            Select a context to manage it.
          </p>
        )}
      </div>
    </div>
  );
}
