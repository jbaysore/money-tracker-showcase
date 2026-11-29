"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { RecoverableOp } from "@/lib/undo";

const KIND_LABEL: Record<string, string> = {
  delete: "Delete",
  "bulk-delete": "Bulk delete",
  "bulk-update": "Bulk edit",
  "import-replace": "Import",
};

const RETENTION_CHOICES: { hours: number; label: string }[] = [
  { hours: 6, label: "6 hours" },
  { hours: 24, label: "24 hours" },
  { hours: 48, label: "2 days" },
  { hours: 168, label: "7 days" },
  { hours: 720, label: "30 days" },
];

// SQLite datetime('now') is UTC "YYYY-MM-DD HH:MM:SS".
function parseUtc(value: string) {
  return new Date(`${value.replace(" ", "T")}Z`);
}

function humanizeDuration(ms: number) {
  const mins = Math.round(ms / 60000);
  if (mins < 60) return `${Math.max(mins, 1)}m`;
  const hours = Math.round(mins / 60);
  if (hours < 48) return `${hours}h`;
  return `${Math.round(hours / 24)}d`;
}

export function RecycleBin({
  operations,
  retentionHours,
}: {
  operations: RecoverableOp[];
  retentionHours: number;
}) {
  const router = useRouter();
  const [pending, setPending] = useState<number | "retention" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  // Captured once at mount — the relative times don't need to tick live.
  const [now] = useState(() => Date.now());

  async function post(body: FormData, key: number | "retention") {
    setPending(key);
    setError(null);
    setMessage(null);
    try {
      const res = await fetch("/api/recycle-bin", {
        method: "POST",
        headers: { Accept: "application/json" },
        body,
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        restored?: number;
      };
      if (!res.ok || !data.ok) {
        setError(data.error ?? "Could not complete the action.");
        return null;
      }
      router.refresh();
      return data;
    } catch {
      setError("Something went wrong. Please try again.");
      return null;
    } finally {
      setPending(null);
    }
  }

  async function changeRetention(hours: number) {
    const body = new FormData();
    body.set("intent", "set-retention");
    body.set("hours", String(hours));
    await post(body, "retention");
  }

  async function restore(op: RecoverableOp) {
    const warn =
      op.kind === "import-replace"
        ? "Restoring this import replaces your current transactions with the previous set. Continue?"
        : `Restore “${op.label}”?`;
    if (!window.confirm(warn)) return;
    const body = new FormData();
    body.set("intent", "restore");
    body.set("id", String(op.id));
    const result = await post(body, op.id);
    if (result) setMessage(`Restored ${result.restored ?? ""} item(s).`);
  }

  return (
    <div className="space-y-6">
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

      <div className="flex flex-wrap items-center gap-2 rounded-md border border-zinc-200 bg-white p-4">
        <label className="text-sm text-zinc-700">
          <span className="mr-2 font-medium">Keep recoverable for</span>
          <select
            value={retentionHours}
            disabled={pending === "retention"}
            onChange={(e) => void changeRetention(Number(e.target.value))}
            className="rounded-md border border-zinc-300 px-2 py-1.5 text-sm"
          >
            {RETENTION_CHOICES.some((c) => c.hours === retentionHours) ? null : (
              <option value={retentionHours}>{retentionHours} hours</option>
            )}
            {RETENTION_CHOICES.map((choice) => (
              <option key={choice.hours} value={choice.hours}>
                {choice.label}
              </option>
            ))}
          </select>
        </label>
        <p className="text-xs text-zinc-500">
          Items older than this are purged automatically.
        </p>
      </div>

      {operations.length === 0 ? (
        <p className="rounded-md border border-dashed border-zinc-300 px-4 py-8 text-center text-sm text-zinc-500">
          Nothing to recover. Deletes, bulk edits, and imports show up here and
          stay recoverable for the window above.
        </p>
      ) : (
        <ul className="space-y-2">
          {operations.map((op) => {
            const created = parseUtc(op.createdAt);
            const expiresMs =
              created.getTime() + retentionHours * 3600_000 - now;
            return (
              <li
                key={op.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-zinc-200 bg-white p-3"
              >
                <div className="min-w-0 text-sm">
                  <p className="font-medium text-zinc-900">
                    <span className="mr-2 rounded-full bg-zinc-100 px-2 py-0.5 text-xs font-medium text-zinc-600">
                      {KIND_LABEL[op.kind] ?? op.kind}
                    </span>
                    {op.label}
                  </p>
                  <p className="mt-0.5 text-xs text-zinc-500">
                    {humanizeDuration(now - created.getTime())} ago ·{" "}
                    {expiresMs > 0
                      ? `expires in ${humanizeDuration(expiresMs)}`
                      : "expiring"}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void restore(op)}
                  disabled={pending !== null}
                  className="rounded-md bg-zinc-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-zinc-800 disabled:opacity-50"
                >
                  {pending === op.id ? "Restoring…" : "Restore"}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
