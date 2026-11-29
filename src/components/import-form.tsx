"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { TransactionInput } from "@/lib/validation";
import type { ImportDiff, ImportPreview } from "@/lib/import-excel";
import { useCurrencyFormatter } from "@/components/currency-provider";
import type { CurrencyFormatter } from "@/lib/currency";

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
  skipped: number;
  errorCount: number;
  tablesFound: string[];
  backup: string;
};

export function ImportForm({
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
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [diff, setDiff] = useState<ImportDiff | null>(null);
  const [committed, setCommitted] = useState<CommitResult | null>(null);

  function applyFile(picked: File | undefined) {
    setServerError(null);
    setPreview(null);
    setDiff(null);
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
    setDiff(null);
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
      const res = await fetch("/api/import", {
        method: "POST",
        headers: { Accept: "application/json" },
        body,
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        preview?: ImportPreview;
        diff?: ImportDiff;
      } & Partial<CommitResult>;
      if (!res.ok || !data.ok) {
        setServerError(data.error ?? "Could not read the workbook.");
        return;
      }
      if (mode === "preview") {
        setPreview(data.preview ?? null);
        setDiff(data.diff ?? null);
      } else {
        setCommitted({
          imported: data.imported ?? 0,
          skipped: data.skipped ?? 0,
          errorCount: data.errorCount ?? 0,
          tablesFound: data.tablesFound ?? [],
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

  // Committed view.
  if (committed) {
    return (
      <div className="max-w-2xl space-y-4">
        <div className="rounded-md border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
          <p className="font-medium">
            Imported {committed.imported} transaction
            {committed.imported === 1 ? "" : "s"}.
          </p>
          <p className="mt-0.5 text-emerald-800">
            Tables: {committed.tablesFound.join(", ") || "none"} · skipped{" "}
            {committed.skipped} · errors {committed.errorCount}
          </p>
          {committed.backup ? (
            <p className="mt-1 text-emerald-800">
              Full pre-import snapshot: {committed.backup}
            </p>
          ) : null}
        </div>
        <div className="flex gap-2">
          <a
            href="/transactions"
            className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800"
          >
            View transactions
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
      action="/api/import"
      encType="multipart/form-data"
      onSubmit={(e) => {
        // Progressive enhancement: with JS we preview first; the native submit
        // (no JS) still commits directly.
        e.preventDefault();
        void send("preview");
      }}
      className="max-w-2xl space-y-6"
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

      {/* Dropzone */}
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

        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="h-10 w-10 text-zinc-400"
        >
          <path d="M12 16V4m0 0L8 8m4-4 4 4" />
          <path d="M4 16v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />
        </svg>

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
              or drag and drop your Excel workbook here
            </p>
            <p className="text-xs text-zinc-400">.xlsx, .xlsm, or .xls · up to 15 MB</p>
          </div>
        )}
      </label>

      {localError ? <p className="text-sm text-red-800">{localError}</p> : null}

      {preview ? (
        <ImportPreviewPanel
          preview={preview}
          diff={diff}
          committing={busy === "commit"}
          onConfirm={() => void send("commit")}
          onCancel={() => {
            setPreview(null);
            setDiff(null);
          }}
        />
      ) : (
        <button
          type="submit"
          disabled={!file || busy !== null}
          className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {busy === "preview" ? "Reading…" : "Preview import"}
        </button>
      )}

      {/* Guidance */}
      <div className="space-y-5 rounded-md border border-zinc-200 bg-white p-4 text-sm">
        <div className="flex items-start gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-amber-900">
          <span aria-hidden="true">⚠️</span>
          <div className="space-y-1.5">
            <p>
              A successful import <strong>replaces all</strong> existing
              transactions. Preview first — nothing changes until you confirm.
            </p>
            <ul className="list-disc space-y-1 pl-5">
              <li>
                If the file can’t be read, your current data is left untouched.
                The upload is processed in memory and{" "}
                <strong>never saved to disk</strong>.
              </li>
              <li>
                A full database snapshot is created automatically immediately
                before the import commits.
              </li>
              <li>
                Reimbursement and personal-debt repayment links belong to the
                replaced transactions, so they are removed. Their cases remain
                and can be linked again afterward, and the recycle-bin import
                undo restores the links with the old rows.
              </li>
              <li>
                Existing context tags carry over to matching rows when the
                workbook has no Contexts column.
              </li>
            </ul>
          </div>
        </div>

        <div>
          <h2 className="font-medium text-zinc-900">What your file should look like</h2>
          <p className="mt-1 text-zinc-600">
            A sheet named <code className="rounded bg-zinc-100 px-1">Spending Entry</code>{" "}
            with these columns (matched by header <em>name</em>, in any order).
            Side-by-side yearly tables such as{" "}
            <code className="rounded bg-zinc-100 px-1">Spending2024</code>,{" "}
            <code className="rounded bg-zinc-100 px-1">Spending2025</code>,{" "}
            <code className="rounded bg-zinc-100 px-1">Spending2026</code> are
            supported.
          </p>
          <div className="mt-2 overflow-x-auto rounded-md border border-zinc-200">
            <table className="min-w-full divide-y divide-zinc-200 text-left text-xs">
              <thead className="bg-zinc-50 text-zinc-600">
                <tr>
                  <th className="px-2 py-1.5 font-medium">Date</th>
                  <th className="px-2 py-1.5 font-medium">Description</th>
                  <th className="px-2 py-1.5 font-medium">Category</th>
                  <th className="px-2 py-1.5 font-medium">Bucket</th>
                  <th className="px-2 py-1.5 font-medium">Contexts</th>
                  <th className="px-2 py-1.5 font-medium text-right">Income</th>
                  <th className="px-2 py-1.5 font-medium text-right">Spending</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 text-zinc-700">
                <tr>
                  <td className="px-2 py-1.5">2026-01-01</td>
                  <td className="px-2 py-1.5">Paycheck</td>
                  <td className="px-2 py-1.5">Income</td>
                  <td className="px-2 py-1.5">Income</td>
                  <td className="px-2 py-1.5 text-zinc-500">Work</td>
                  <td className="px-2 py-1.5 text-right tabular-nums">2500.00</td>
                  <td className="px-2 py-1.5 text-right text-zinc-400">—</td>
                </tr>
                <tr>
                  <td className="px-2 py-1.5">2026-01-15</td>
                  <td className="px-2 py-1.5">Trader Joe’s</td>
                  <td className="px-2 py-1.5">Groceries</td>
                  <td className="px-2 py-1.5">Essential</td>
                  <td className="px-2 py-1.5">Vacation; Relationship</td>
                  <td className="px-2 py-1.5 text-right text-zinc-400">—</td>
                  <td className="px-2 py-1.5 text-right tabular-nums">84.20</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <p className="text-zinc-500">
          Blank rows are skipped automatically. Rows that can’t be read are
          skipped and listed in the preview — they won’t block the rest. The{" "}
          <code className="rounded bg-zinc-100 px-1">Month</code> column is
          optional and ignored (it’s derived from each row’s date).
          The optional{" "}
          <code className="rounded bg-zinc-100 px-1">Contexts</code> column uses
          semicolons between tags; missing context names are created.
        </p>
      </div>
    </form>
  );
}

function ImportPreviewPanel({
  preview,
  diff,
  committing,
  onConfirm,
  onCancel,
}: {
  preview: ImportPreview;
  diff: ImportDiff | null;
  committing: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const formatCurrency = useCurrencyFormatter();
  return (
    <div className="space-y-4 rounded-md border border-zinc-300 bg-white p-4">
      <div>
        <h2 className="text-sm font-semibold text-zinc-900">Review this import</h2>
        <p className="mt-0.5 text-sm text-zinc-600">
          Nothing has changed yet. Confirm to <strong>replace all</strong>{" "}
          existing transactions with the {preview.count} below. A full database
          snapshot will be created first.
        </p>
      </div>

      {diff ? <ImportDiffSection diff={diff} /> : null}

      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Rows" value={String(preview.count)} />
        <Stat label="Income" value={formatCurrency(preview.incomeTotal)} />
        <Stat label="Spending" value={formatCurrency(preview.spendingTotal)} />
        <Stat label="Net" value={formatCurrency(preview.net)} />
        <Stat
          label="Date range"
          value={
            preview.minDate && preview.maxDate
              ? `${preview.minDate} → ${preview.maxDate}`
              : "—"
          }
          wide
        />
        <Stat
          label="Tables"
          value={preview.tablesFound.join(", ") || "—"}
          wide
        />
        <Stat label="Skipped rows" value={String(preview.skipped)} />
        <Stat label="Categories" value={String(preview.categories.length)} />
        <Stat label="Contexts" value={String(preview.contexts.length)} />
      </dl>

      {preview.errors.length > 0 ? (
        <details className="rounded-md border border-amber-200 bg-amber-50 p-3 text-sm">
          <summary className="cursor-pointer font-medium text-amber-900">
            {preview.errors.length} row
            {preview.errors.length === 1 ? "" : "s"} skipped with errors
          </summary>
          <ul className="mt-2 max-h-40 space-y-1 overflow-y-auto text-amber-900">
            {preview.errors.slice(0, 100).map((err, i) => (
              <li key={i}>
                <span className="font-medium">{err.table}</span> row {err.row}:{" "}
                {err.message}
              </li>
            ))}
            {preview.errors.length > 100 ? (
              <li className="text-amber-700">
                …and {preview.errors.length - 100} more
              </li>
            ) : null}
          </ul>
        </details>
      ) : null}

      {preview.categories.length > 0 ? (
        <div className="text-sm">
          <p className="mb-1 font-medium text-zinc-700">Categories</p>
          <div className="flex flex-wrap gap-1.5">
            {preview.categories.slice(0, 24).map((c) => (
              <span
                key={c.category}
                className="rounded-full bg-zinc-100 px-2 py-0.5 text-xs text-zinc-700"
              >
                {c.category} · {c.count}
              </span>
            ))}
            {preview.categories.length > 24 ? (
              <span className="px-1 text-xs text-zinc-500">
                +{preview.categories.length - 24} more
              </span>
            ) : null}
          </div>
        </div>
      ) : null}

      <div>
        <p className="mb-1 text-sm font-medium text-zinc-700">
          Sample rows (first {preview.sampleRows.length})
        </p>
        <div className="overflow-x-auto rounded-md border border-zinc-200">
          <table className="min-w-full divide-y divide-zinc-200 text-left text-xs">
            <thead className="bg-zinc-50 text-zinc-600">
              <tr>
                <th className="px-2 py-1.5 font-medium">Date</th>
                <th className="px-2 py-1.5 font-medium">Description</th>
                <th className="px-2 py-1.5 font-medium">Category</th>
                <th className="px-2 py-1.5 font-medium">Bucket</th>
                <th className="px-2 py-1.5 font-medium">Contexts</th>
                <th className="px-2 py-1.5 font-medium">Type</th>
                <th className="px-2 py-1.5 text-right font-medium">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 text-zinc-700">
              {preview.sampleRows.map((row, i) => (
                <tr key={i}>
                  <td className="whitespace-nowrap px-2 py-1.5">{row.date}</td>
                  <td className="px-2 py-1.5">{row.description || "—"}</td>
                  <td className="px-2 py-1.5">{row.category}</td>
                  <td className="px-2 py-1.5">{row.bucket}</td>
                  <td className="px-2 py-1.5">
                    {row.contextNames?.join(", ") || "—"}
                  </td>
                  <td className="px-2 py-1.5 capitalize">{row.entryType}</td>
                  <td className="whitespace-nowrap px-2 py-1.5 text-right tabular-nums">
                    {formatCurrency(row.amount)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={onConfirm}
          disabled={committing}
          className="rounded-md bg-red-700 px-4 py-2 text-sm font-medium text-white hover:bg-red-800 disabled:opacity-50"
        >
          {committing
            ? "Replacing…"
            : `Confirm & replace all with ${preview.count} rows`}
        </button>
        <button
          type="button"
          onClick={onCancel}
          disabled={committing}
          className="rounded-md border border-zinc-300 px-4 py-2 text-sm text-zinc-700 hover:bg-zinc-50 disabled:opacity-50"
        >
          Cancel
        </button>
      </div>
    </div>
  );
}

function rowLine(row: TransactionInput, formatCurrency: CurrencyFormatter) {
  return `${row.date} · ${row.description || "—"} · ${row.category}/${row.bucket} · ${formatCurrency(row.amount)}`;
}

function ImportDiffSection({ diff }: { diff: ImportDiff }) {
  const formatCurrency = useCurrencyFormatter();
  const noChange =
    diff.added === 0 && diff.removed === 0 && diff.changed === 0;
  return (
    <div className="space-y-3 rounded-md border border-zinc-200 bg-zinc-50 p-3">
      <div>
        <h3 className="text-sm font-semibold text-zinc-900">
          Compared with your current data
        </h3>
        <p className="mt-0.5 text-xs text-zinc-500">
          Rows are matched by date, description, amount, and type; a different
          category or bucket counts as a change.
        </p>
      </div>

      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <DiffStat label="Added" value={diff.added} tone="emerald" />
        <DiffStat label="Removed" value={diff.removed} tone="red" />
        <DiffStat label="Changed" value={diff.changed} tone="amber" />
        <DiffStat label="Unchanged" value={diff.unchanged} tone="zinc" />
      </dl>

      {noChange ? (
        <p className="text-xs text-zinc-500">
          This import matches your current data exactly — nothing would change.
        </p>
      ) : null}

      {diff.changedSamples.length > 0 ? (
        <details className="text-sm">
          <summary className="cursor-pointer font-medium text-amber-800">
            Changed rows ({diff.changed})
          </summary>
          <ul className="mt-1 space-y-1 text-xs text-zinc-700">
            {diff.changedSamples.map((change, i) => (
              <li key={i}>
                {change.from.date} · {change.from.description || "—"} ·{" "}
                {formatCurrency(change.from.amount)}:{" "}
                <span className="text-red-700">
                  {change.from.category}/{change.from.bucket}
                </span>{" "}
                →{" "}
                <span className="text-emerald-700">
                  {change.to.category}/{change.to.bucket}
                </span>
              </li>
            ))}
            {diff.changed > diff.changedSamples.length ? (
              <li className="text-zinc-500">
                …and {diff.changed - diff.changedSamples.length} more
              </li>
            ) : null}
          </ul>
        </details>
      ) : null}

      {diff.addedSamples.length > 0 ? (
        <details className="text-sm">
          <summary className="cursor-pointer font-medium text-emerald-800">
            Added rows ({diff.added})
          </summary>
          <ul className="mt-1 space-y-1 text-xs text-zinc-700">
            {diff.addedSamples.map((row, i) => (
              <li key={i}>{rowLine(row, formatCurrency)}</li>
            ))}
            {diff.added > diff.addedSamples.length ? (
              <li className="text-zinc-500">
                …and {diff.added - diff.addedSamples.length} more
              </li>
            ) : null}
          </ul>
        </details>
      ) : null}

      {diff.removedSamples.length > 0 ? (
        <details className="text-sm">
          <summary className="cursor-pointer font-medium text-red-800">
            Removed rows ({diff.removed})
          </summary>
          <ul className="mt-1 space-y-1 text-xs text-zinc-700">
            {diff.removedSamples.map((row, i) => (
              <li key={i}>{rowLine(row, formatCurrency)}</li>
            ))}
            {diff.removed > diff.removedSamples.length ? (
              <li className="text-zinc-500">
                …and {diff.removed - diff.removedSamples.length} more
              </li>
            ) : null}
          </ul>
        </details>
      ) : null}
    </div>
  );
}

const DIFF_TONES = {
  emerald: "border-emerald-200 bg-emerald-50 text-emerald-900",
  red: "border-red-200 bg-red-50 text-red-900",
  amber: "border-amber-200 bg-amber-50 text-amber-900",
  zinc: "border-zinc-200 bg-white text-zinc-900",
} as const;

function DiffStat({
  label,
  value,
  tone,
}: {
  label: string;
  value: number;
  tone: keyof typeof DIFF_TONES;
}) {
  return (
    <div className={`rounded-md border p-2 ${DIFF_TONES[tone]}`}>
      <dt className="text-xs opacity-80">{label}</dt>
      <dd className="mt-0.5 text-lg font-semibold tabular-nums">{value}</dd>
    </div>
  );
}

function Stat({
  label,
  value,
  wide,
}: {
  label: string;
  value: string;
  wide?: boolean;
}) {
  return (
    <div
      className={`rounded-md border border-zinc-200 bg-zinc-50 p-2 ${
        wide ? "col-span-2" : ""
      }`}
    >
      <dt className="text-xs text-zinc-500">{label}</dt>
      <dd className="mt-0.5 text-sm font-medium tabular-nums text-zinc-900">
        {value}
      </dd>
    </div>
  );
}
