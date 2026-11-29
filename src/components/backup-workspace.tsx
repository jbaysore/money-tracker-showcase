"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { BackupPreview, DatabaseSnapshot } from "@/lib/backups";

type RestoreSource =
  | { type: "upload"; file: File }
  | { type: "snapshot"; name: string };

export function BackupWorkspace({
  snapshots,
  restored,
}: {
  snapshots: DatabaseSnapshot[];
  restored: boolean;
}) {
  const router = useRouter();
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(
    restored ? "Database restored successfully. A pre-restore snapshot was retained below." : null,
  );
  const [upload, setUpload] = useState<File | null>(null);
  const [preview, setPreview] = useState<BackupPreview | null>(null);
  const [previewSource, setPreviewSource] = useState<RestoreSource | null>(null);
  const [confirmation, setConfirmation] = useState("");

  async function postBackup(body: FormData, key: string) {
    setPending(key);
    setError(null);
    setMessage(null);
    try {
      const response = await fetch("/api/backups", {
        method: "POST",
        headers: { Accept: "application/json" },
        body,
      });
      const data = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
      };
      if (!response.ok || !data.ok) throw new Error(data.error ?? "Backup action failed.");
      router.refresh();
      return true;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Backup action failed.");
      return false;
    } finally {
      setPending(null);
    }
  }

  async function createSnapshot() {
    const body = new FormData();
    body.set("intent", "create");
    if (await postBackup(body, "create")) setMessage("Manual snapshot created.");
  }

  async function deleteSnapshot(snapshot: DatabaseSnapshot) {
    if (!window.confirm(`Delete snapshot “${snapshot.name}”? This cannot be undone.`)) return;
    const body = new FormData();
    body.set("intent", "delete");
    body.set("name", snapshot.name);
    if (await postBackup(body, `delete-${snapshot.name}`)) setMessage("Snapshot deleted.");
  }

  function restoreBody(source: RestoreSource, mode: "preview" | "commit") {
    const body = new FormData();
    body.set("mode", mode);
    body.set("source", source.type);
    if (source.type === "upload") body.set("file", source.file);
    else body.set("name", source.name);
    if (mode === "commit") body.set("confirmation", confirmation);
    return body;
  }

  async function previewRestore(source: RestoreSource) {
    setPending("preview");
    setError(null);
    setMessage(null);
    setPreview(null);
    setPreviewSource(null);
    setConfirmation("");
    try {
      const response = await fetch("/api/backups/restore", {
        method: "POST",
        headers: { Accept: "application/json" },
        body: restoreBody(source, "preview"),
      });
      const data = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        preview?: BackupPreview;
      };
      if (!response.ok || !data.ok || !data.preview) {
        throw new Error(data.error ?? "Could not preview this backup.");
      }
      setPreview(data.preview);
      setPreviewSource(source);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not preview this backup.");
    } finally {
      setPending(null);
    }
  }

  async function confirmRestore() {
    if (!previewSource || confirmation !== "RESTORE") return;
    setPending("restore");
    setError(null);
    try {
      const response = await fetch("/api/backups/restore", {
        method: "POST",
        headers: { Accept: "application/json" },
        body: restoreBody(previewSource, "commit"),
      });
      const data = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
      };
      if (!response.ok || !data.ok) throw new Error(data.error ?? "Restore failed.");
      window.location.assign("/backups?restored=1");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Restore failed.");
      setPending(null);
    }
  }

  return (
    <div className="space-y-8">
      {error ? (
        <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
          {error}
        </p>
      ) : null}
      {message ? (
        <p className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
          {message}
        </p>
      ) : null}

      <section className="space-y-4 rounded-md border border-zinc-200 bg-white p-4">
        <div>
          <h2 className="text-lg font-semibold text-zinc-900">Back up now</h2>
          <p className="text-sm text-zinc-500">
            A full database backup includes transactions, settings, reimbursements, debts, notes, contexts, templates, net worth, and recycle-bin history.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <a
            href="/api/backups/download"
            className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800"
          >
            Download current database
          </a>
          <button
            type="button"
            onClick={() => void createSnapshot()}
            disabled={pending !== null}
            className="rounded-md border border-zinc-300 px-4 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-50"
          >
            {pending === "create" ? "Creating…" : "Create server snapshot"}
          </button>
        </div>
        <p className="text-xs text-zinc-500">
          Imports automatically create a full snapshot first. The newest 10 pre-import, 10 pre-net-worth-import, and 10 pre-restore snapshots are retained; manual snapshots remain until deleted.
        </p>
      </section>

      <section className="space-y-3">
        <div>
          <h2 className="text-lg font-semibold text-zinc-900">Stored snapshots</h2>
          <p className="text-sm text-zinc-500">Download one for off-device storage or preview it before restoring.</p>
        </div>
        {snapshots.length === 0 ? (
          <p className="rounded-md border border-dashed border-zinc-300 px-4 py-8 text-center text-sm text-zinc-500">
            No stored snapshots yet.
          </p>
        ) : (
          <ul className="space-y-2">
            {snapshots.map((snapshot) => (
              <li key={snapshot.name} className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-zinc-200 bg-white p-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-zinc-900">{snapshot.name}</p>
                  <p className="mt-0.5 text-xs text-zinc-500">
                    {snapshotLabel(snapshot.kind)} · {new Date(snapshot.createdAt).toLocaleString()} · {formatBytes(snapshot.size)}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <a href={`/api/backups/download?snapshot=${encodeURIComponent(snapshot.name)}`} className="rounded-md border border-zinc-300 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50">
                    Download
                  </a>
                  <button type="button" onClick={() => void previewRestore({ type: "snapshot", name: snapshot.name })} disabled={pending !== null} className="rounded-md border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-900 disabled:opacity-50">
                    Preview restore
                  </button>
                  <button type="button" onClick={() => void deleteSnapshot(snapshot)} disabled={pending !== null} className="rounded-md border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-medium text-red-800 disabled:opacity-50">
                    Delete
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="space-y-4 rounded-md border border-zinc-200 bg-white p-4">
        <div>
          <h2 className="text-lg font-semibold text-zinc-900">Restore an uploaded backup</h2>
          <p className="text-sm text-zinc-500">
            Preview validates SQLite integrity, applies any missing app migrations to a temporary copy, and summarizes its contents without changing live data.
          </p>
        </div>
        <input
          type="file"
          accept=".sqlite,.db,application/vnd.sqlite3,application/x-sqlite3"
          onChange={(event) => {
            setUpload(event.target.files?.[0] ?? null);
            setPreview(null);
            setPreviewSource(null);
            setConfirmation("");
          }}
          className="block w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm"
        />
        <button
          type="button"
          onClick={() => upload && void previewRestore({ type: "upload", file: upload })}
          disabled={!upload || pending !== null}
          className="rounded-md border border-amber-300 bg-amber-50 px-4 py-2 text-sm font-medium text-amber-900 disabled:opacity-50"
        >
          {pending === "preview" ? "Validating…" : "Preview uploaded backup"}
        </button>
      </section>

      {preview && previewSource ? (
        <section className="space-y-4 rounded-md border-2 border-red-300 bg-white p-4">
          <div>
            <h2 className="text-lg font-semibold text-red-800">Confirm full database restore</h2>
            <p className="mt-1 text-sm text-zinc-600">
              Restoring <strong>{preview.sourceName}</strong> replaces the entire live database. A fresh pre-restore snapshot will be created automatically first.
            </p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <PreviewStat label="Transactions" value={preview.transactionCount} />
            <PreviewStat label="Reimbursements" value={preview.reimbursementCount} />
            <PreviewStat label="Personal debts" value={preview.personalDebtCount} />
            <PreviewStat label="Review notes" value={preview.reviewNoteCount} />
            <PreviewStat label="Net worth snapshots" value={preview.netWorthSnapshotCount} />
          </div>
          <p className="text-sm text-zinc-600">
            Transaction dates: {preview.firstTransactionDate && preview.lastTransactionDate ? `${preview.firstTransactionDate} through ${preview.lastTransactionDate}` : "no transactions"} · Size {formatBytes(preview.size)} · Integrity check passed
          </p>
          <label className="block max-w-sm text-sm">
            <span className="mb-1 block font-medium text-zinc-700">
              Type <span className="font-mono">RESTORE</span> to enable the final button
            </span>
            <input value={confirmation} onChange={(event) => setConfirmation(event.target.value)} autoComplete="off" className="w-full rounded-md border border-red-300 bg-white px-3 py-2 font-mono text-sm text-zinc-900" />
          </label>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => void confirmRestore()} disabled={confirmation !== "RESTORE" || pending !== null} className="rounded-md bg-red-700 px-4 py-2 text-sm font-medium text-white disabled:opacity-40">
              {pending === "restore" ? "Restoring…" : "Replace database with this backup"}
            </button>
            <button type="button" onClick={() => { setPreview(null); setPreviewSource(null); setConfirmation(""); }} disabled={pending !== null} className="rounded-md border border-zinc-300 px-4 py-2 text-sm text-zinc-700">
              Cancel
            </button>
          </div>
        </section>
      ) : null}
    </div>
  );
}

function snapshotLabel(kind: DatabaseSnapshot["kind"]) {
  if (kind === "before-import") return "Automatic · before import";
  if (kind === "before-restore") return "Automatic · before restore";
  if (kind === "before-net-worth-import") return "Automatic · before net worth import";
  return "Manual";
}

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function PreviewStat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-md border border-zinc-200 bg-zinc-50 px-3 py-2">
      <p className="text-xs uppercase tracking-wide text-zinc-500">{label}</p>
      <p className="mt-1 text-xl font-semibold tabular-nums text-zinc-900">{value}</p>
    </div>
  );
}
