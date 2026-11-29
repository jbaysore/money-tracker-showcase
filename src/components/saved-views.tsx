"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { SavedViewRecord } from "@/lib/saved-views";

export function SavedViews({
  views,
  currentQuery,
}: {
  views: SavedViewRecord[];
  currentQuery: string;
}) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);

  async function post(body: FormData) {
    setPending(true);
    setError(null);
    try {
      const res = await fetch("/api/views", {
        method: "POST",
        headers: { Accept: "application/json" },
        body,
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setError(data.error ?? "Could not save the view.");
        return false;
      }
      router.refresh();
      return true;
    } catch {
      setError("Something went wrong. Please try again.");
      return false;
    } finally {
      setPending(false);
    }
  }

  async function save() {
    const body = new FormData();
    body.set("intent", "save");
    body.set("name", name);
    body.set("query", currentQuery);
    if (await post(body)) {
      setName("");
      setAdding(false);
    }
  }

  async function remove(id: number) {
    const body = new FormData();
    body.set("intent", "delete");
    body.set("id", String(id));
    await post(body);
  }

  const hasFilters = currentQuery.length > 0;

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-medium uppercase tracking-wide text-zinc-500">
          Views
        </span>

        {views.length === 0 ? (
          <span className="text-sm text-zinc-400">No saved views yet</span>
        ) : (
          views.map((view) => {
            const active = view.query === currentQuery;
            return (
              <span
                key={view.id}
                className={`inline-flex items-center gap-1 rounded-full border px-1 text-sm ${
                  active
                    ? "border-zinc-900 bg-zinc-900 text-white"
                    : "border-zinc-300 bg-white text-zinc-700"
                }`}
              >
                <Link
                  href={view.query ? `/transactions?${view.query}` : "/transactions"}
                  className="rounded-full py-1 pl-2 hover:underline"
                >
                  {view.name}
                </Link>
                <button
                  type="button"
                  onClick={() => void remove(view.id)}
                  disabled={pending}
                  aria-label={`Delete view ${view.name}`}
                  title="Delete view"
                  className={`rounded-full px-1 leading-none ${
                    active ? "hover:bg-white/20" : "text-zinc-400 hover:text-zinc-700"
                  }`}
                >
                  ×
                </button>
              </span>
            );
          })
        )}

        {adding ? (
          <form
            className="inline-flex items-center gap-1"
            onSubmit={(event) => {
              event.preventDefault();
              if (name.trim()) void save();
            }}
          >
            <input
              type="text"
              value={name}
              maxLength={80}
              placeholder="View name"
              autoFocus
              disabled={pending}
              onChange={(event) => setName(event.target.value)}
              className="w-40 rounded-md border border-zinc-300 px-2 py-1 text-sm"
            />
            <button
              type="submit"
              disabled={pending || !name.trim()}
              className="rounded-md bg-zinc-900 px-2 py-1 text-sm font-medium text-white hover:bg-zinc-800 disabled:opacity-50"
            >
              Save
            </button>
            <button
              type="button"
              disabled={pending}
              onClick={() => {
                setAdding(false);
                setName("");
                setError(null);
              }}
              className="rounded-md border border-zinc-300 px-2 py-1 text-sm text-zinc-600 hover:bg-zinc-50"
            >
              Cancel
            </button>
          </form>
        ) : (
          <button
            type="button"
            onClick={() => {
              setAdding(true);
              setError(null);
            }}
            disabled={!hasFilters}
            title={
              hasFilters
                ? "Save the current filters and sort as a view"
                : "Apply a filter, search, or sort first"
            }
            className="rounded-full border border-dashed border-zinc-300 px-3 py-1 text-sm text-zinc-600 hover:bg-zinc-50 disabled:opacity-50"
          >
            + Save current view
          </button>
        )}
      </div>
      {error ? <p className="text-sm text-red-700">{error}</p> : null}
    </div>
  );
}
