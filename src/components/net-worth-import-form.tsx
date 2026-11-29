"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useCurrencyFormatter } from "@/components/currency-provider";
import {
  NET_WORTH_ACCOUNT_TYPE_LABELS,
  type NetWorthAccountType,
} from "@/lib/net-worth-core";
import type { NetWorthImportPreview } from "@/lib/net-worth-core";

const ACCEPTED = [".xlsx", ".xlsm", ".xls"];
const MAX_BYTES = 15 * 1024 * 1024;

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function hasAcceptedExtension(name: string) {
  const lower = name.toLowerCase();
  return ACCEPTED.some((ext) => lower.endsWith(ext));
}

type CommitResult = {
  imported: number;
  accountCount: number;
  skipped: number;
  errorCount: number;
  backup: string;
};

export function NetWorthImportForm({
  error,
  success,
  summary,
}: {
  error?: string;
  success?: string;
  summary?: string;
}) {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<{ name: string; size: number } | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState<null | "preview" | "commit">(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const [preview, setPreview] = useState<NetWorthImportPreview | null>(null);
  const [committed, setCommitted] = useState<CommitResult | null>(null);

  function applyFile(picked: File | undefined) {
    setServerError(null);
    setPreview(null);
    if (!picked) {
      setFile(null);
      return;
    }
    if (!hasAcceptedExtension(picked.name)) {
      setLocalError(
        `“${picked.name}” isn’t an Excel workbook. Use a .xlsx, .xlsm, or .xls file.`,
      );
      setFile(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }
    if (picked.size > MAX_BYTES) {
      setLocalError(
        `That file is ${formatBytes(picked.size)}. The limit is 15 MB.`,
      );
      setFile(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }
    setLocalError(null);
    setFile({ name: picked.name, size: picked.size });
  }

  function onDrop(e: React.DragEvent) {
    e.preventDefault();
    setDragging(false);
    const dropped = e.dataTransfer.files;
    if (dropped.length && fileInputRef.current) {
      fileInputRef.current.files = dropped;
      applyFile(dropped[0]);
    }
  }

  function reset() {
    setFile(null);
    setLocalError(null);
    setServerError(null);
    setPreview(null);
    setCommitted(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  async function send(mode: "preview" | "commit") {
    const picked = fileInputRef.current?.files?.[0];
    if (!picked) {
      setLocalError("Choose an Excel workbook first.");
      return;
    }
    setBusy(mode);
    setServerError(null);
    try {
      const body = new FormData();
      body.append("file", picked);
      body.append("mode", mode);
      const res = await fetch("/api/import/net-worth", {
        method: "POST",
        headers: { Accept: "application/json" },
        body,
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        preview?: NetWorthImportPreview;
      } & Partial<CommitResult>;
      if (!res.ok || !data.ok) {
        setServerError(data.error ?? "Could not read the workbook.");
        return;
      }
      if (mode === "preview") {
        setPreview(data.preview ?? null);
      } else {
        setCommitted({
          imported: data.imported ?? 0,
          accountCount: data.accountCount ?? 0,
          skipped: data.skipped ?? 0,
          errorCount: data.errorCount ?? 0,
          backup: data.backup ?? "",
        });
        setPreview(null);
        router.refresh();
      }
    } catch {
      setServerError("Something went wrong. Please try again.");
    } finally {
      setBusy(null);
    }
  }

  if (committed) {
    return (
      <div className="space-y-4">
        <div className="rounded-md border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
          <p className="font-medium">
            Imported {committed.imported} snapshot
            {committed.imported === 1 ? "" : "s"} across{" "}
            {committed.accountCount} account
            {committed.accountCount === 1 ? "" : "s"}.
          </p>
          <p className="mt-0.5 text-emerald-800">
            Transactions were not changed · skipped {committed.skipped} · errors{" "}
            {committed.errorCount}
          </p>
          {committed.backup ? (
            <p className="mt-1 text-emerald-800">
              Full pre-import snapshot: {committed.backup}
            </p>
          ) : null}
        </div>
        <div className="flex flex-wrap gap-2">
          <a
            href="/net-worth"
            className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800"
          >
            View net worth
          </a>
          <a
            href="/backups"
            className="rounded-md border border-zinc-300 px-4 py-2 text-sm text-zinc-700 hover:bg-zinc-50"
          >
            View backups
          </a>
          <button
            type="button"
            onClick={reset}
            className="rounded-md border border-zinc-300 px-4 py-2 text-sm text-zinc-700 hover:bg-zinc-50"
          >
            Import another
          </button>
        </div>
      </div>
    );
  }

  return (
    <form
      method="POST"
      action="/api/import/net-worth"
      encType="multipart/form-data"
      onSubmit={(e) => {
        e.preventDefault();
        void send("preview");
      }}
      className="space-y-6"
    >
      {error ? (
        <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
          {error}
        </p>
      ) : null}
      {success ? (
        <div className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
          <p className="font-medium">{success}</p>
          {summary ? <p className="mt-0.5 text-emerald-800">{summary}</p> : null}
        </div>
      ) : null}
      {serverError ? (
        <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
          {serverError}
        </p>
      ) : null}

      <label
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={`flex cursor-pointer flex-col items-center justify-center gap-3 rounded-lg border-2 border-dashed px-6 py-10 text-center transition-colors ${
          dragging
            ? "border-zinc-900 bg-zinc-50"
            : "border-zinc-300 bg-white hover:border-zinc-400 hover:bg-zinc-50"
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          name="file"
          accept=".xlsx,.xlsm,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel.sheet.macroEnabled.12,application/vnd.ms-excel"
          required
          className="sr-only"
          onChange={(e) => applyFile(e.target.files?.[0])}
        />
        {file ? (
          <div className="space-y-1">
            <p className="text-sm font-medium text-zinc-900">{file.name}</p>
            <p className="text-xs text-zinc-500">{formatBytes(file.size)}</p>
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                reset();
              }}
              className="text-xs text-zinc-500 underline hover:text-zinc-900"
            >
              Choose a different file
            </button>
          </div>
        ) : (
          <div className="space-y-2">
            <span className="inline-block rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white">
              Choose file
            </span>
            <p className="text-sm text-zinc-500">
              or drag and drop the same spending workbook — only the Net Worth
              sheet is read
            </p>
            <p className="text-xs text-zinc-400">
              .xlsx, .xlsm, or .xls · up to 15 MB
            </p>
          </div>
        )}
      </label>

      {localError ? <p className="text-sm text-red-800">{localError}</p> : null}

      {preview ? (
        <NetWorthPreviewPanel
          preview={preview}
          committing={busy === "commit"}
          onConfirm={() => void send("commit")}
          onCancel={() => setPreview(null)}
        />
      ) : (
        <button
          type="submit"
          disabled={!file || busy !== null}
          className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {busy === "preview" ? "Reading…" : "Preview net worth import"}
        </button>
      )}

      <div className="space-y-3 rounded-md border border-zinc-200 bg-white p-4 text-sm text-zinc-600">
        <p>
          Reads a sheet named{" "}
          <code className="rounded bg-zinc-100 px-1">Net Worth</code> with
          columns Date, Account Name, Institution, Type, and Balance. Separator
          rows and the summary table to the right are ignored. Spending sheets
          in the same file are not imported.
        </p>
        <p>
          Confirming <strong>replaces net-worth snapshots and accounts</strong>{" "}
          in this app. Transactions, reimbursements, and personal debts stay as
          they are. A full database snapshot is created first.
        </p>
      </div>
    </form>
  );
}

function NetWorthPreviewPanel({
  preview,
  committing,
  onConfirm,
  onCancel,
}: {
  preview: NetWorthImportPreview;
  committing: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const formatCurrency = useCurrencyFormatter();
  return (
    <div className="space-y-4 rounded-md border border-zinc-300 bg-white p-4">
      <div>
        <h3 className="text-sm font-semibold text-zinc-900">
          Review this net worth import
        </h3>
        <p className="mt-0.5 text-sm text-zinc-600">
          Nothing has changed yet. Confirm to replace all net-worth data with{" "}
          {preview.snapshotCount} snapshot
          {preview.snapshotCount === 1 ? "" : "s"}. Transactions will not be
          touched.
        </p>
      </div>
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Snapshots" value={String(preview.snapshotCount)} />
        <Stat label="Accounts" value={String(preview.accountCount)} />
        <Stat
          label="Latest net worth"
          value={
            preview.latest ? formatCurrency(preview.latest.netWorth) : "—"
          }
        />
        <Stat
          label="Date range"
          value={
            preview.minDate && preview.maxDate
              ? `${preview.minDate} → ${preview.maxDate}`
              : "—"
          }
        />
      </dl>
      {preview.latest ? (
        <p className="text-sm text-zinc-600">
          On {preview.latest.date}: assets {formatCurrency(preview.latest.assets)}{" "}
          · liabilities {formatCurrency(preview.latest.liabilities)}
        </p>
      ) : null}
      {preview.accounts.length > 0 ? (
        <ul className="flex flex-wrap gap-1.5 text-xs">
          {preview.accounts.map((account) => (
            <li
              key={account.name}
              className="rounded-full border border-zinc-200 bg-zinc-50 px-2 py-0.5 text-zinc-700"
            >
              {account.name}
              <span className="text-zinc-500">
                {" "}
                · {typeLabel(account.type)}
              </span>
            </li>
          ))}
        </ul>
      ) : null}
      {preview.sampleSnapshots.length > 0 ? (
        <div className="overflow-x-auto rounded-md border border-zinc-200">
          <table className="min-w-full divide-y divide-zinc-200 text-left text-sm">
            <thead className="bg-zinc-50 text-xs text-zinc-600">
              <tr>
                <th className="px-3 py-1.5 font-medium">Date</th>
                <th className="px-3 py-1.5 font-medium">Accounts</th>
                <th className="px-3 py-1.5 text-right font-medium">Net worth</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {preview.sampleSnapshots.map((snapshot) => (
                <tr key={snapshot.date}>
                  <td className="px-3 py-1.5 tabular-nums">{snapshot.date}</td>
                  <td className="px-3 py-1.5">{snapshot.accounts}</td>
                  <td className="px-3 py-1.5 text-right tabular-nums">
                    {formatCurrency(snapshot.netWorth)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      {preview.errors.length > 0 ? (
        <details className="rounded-md border border-amber-200 bg-amber-50 p-3 text-sm">
          <summary className="cursor-pointer font-medium text-amber-900">
            {preview.errors.length} row
            {preview.errors.length === 1 ? "" : "s"} skipped with errors
          </summary>
          <ul className="mt-2 max-h-40 space-y-1 overflow-y-auto text-amber-900">
            {preview.errors.slice(0, 100).map((err, i) => (
              <li key={i}>
                Row {err.row}: {err.message}
              </li>
            ))}
          </ul>
        </details>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={onConfirm}
          disabled={committing}
          className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800 disabled:opacity-50"
        >
          {committing
            ? "Importing…"
            : `Confirm & replace net worth (${preview.snapshotCount})`}
        </button>
        <button
          type="button"
          onClick={onCancel}
          disabled={committing}
          className="rounded-md border border-zinc-300 px-4 py-2 text-sm text-zinc-700 hover:bg-zinc-50"
        >
          Cancel
        </button>
      </div>
    </div>
  );
}

function typeLabel(type: NetWorthAccountType) {
  return NET_WORTH_ACCOUNT_TYPE_LABELS[type];
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md border border-zinc-200 bg-zinc-50 px-3 py-2">
      <dt className="text-xs uppercase tracking-wide text-zinc-500">{label}</dt>
      <dd className="mt-1 text-sm font-medium tabular-nums text-zinc-900">
        {value}
      </dd>
    </div>
  );
}
