import { NextResponse } from "next/server";
import { redirectTo } from "@/lib/http";
import { isLoggedInFromRequestHeaders } from "@/lib/session";
import { listTransactions, replaceAllTransactions } from "@/lib/transactions";
import {
  diffImport,
  parseSpendingWorkbook,
  preserveMissingContexts,
  summarizeImport,
} from "@/lib/import-excel";
import { listTransactionContexts } from "@/lib/contexts";
import { createDatabaseSnapshot } from "@/lib/backups";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const MAX_BYTES = 15 * 1024 * 1024;

export async function POST(request: Request) {
  const wantsJson =
    request.headers.get("accept")?.includes("application/json") ?? false;

  if (!(await isLoggedInFromRequestHeaders())) {
    return wantsJson
      ? NextResponse.json(
          { ok: false, error: "Your session expired. Please log in again." },
          { status: 401 },
        )
      : redirectTo("/login");
  }

  // JSON callers (the preview UI) default to a safe preview; the no-JS form
  // fallback commits directly, matching the pre-preview behavior.
  const formData = await request.formData();
  const mode = String(formData.get("mode") ?? (wantsJson ? "preview" : "commit"));
  const commit = mode === "commit";

  const redirectError = (message: string) =>
    redirectTo(`/import?error=${encodeURIComponent(message)}`, 303);

  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    const message = "Choose an Excel .xlsx or .xlsm file";
    return wantsJson
      ? NextResponse.json({ ok: false, error: message }, { status: 400 })
      : redirectError(message);
  }
  if (file.size > MAX_BYTES) {
    const message = "File too large (limit 15 MB)";
    return wantsJson
      ? NextResponse.json({ ok: false, error: message }, { status: 400 })
      : redirectError(message);
  }
  const name = file.name.toLowerCase();
  if (
    !name.endsWith(".xlsx") &&
    !name.endsWith(".xlsm") &&
    !name.endsWith(".xls")
  ) {
    const message = "Only .xlsx, .xlsm, and .xls files supported";
    return wantsJson
      ? NextResponse.json({ ok: false, error: message }, { status: 400 })
      : redirectError(message);
  }

  try {
    const buffer = await file.arrayBuffer();
    const { rows, result } = parseSpendingWorkbook(buffer);
    if (rows.length === 0) {
      const message =
        result.errors[0]?.message ?? "No valid spending rows found";
      return wantsJson
        ? NextResponse.json({ ok: false, error: message }, { status: 400 })
        : redirectError(message);
    }

    const existingRows = listTransactions();
    const existingContextRows = listTransactionContexts(
      existingRows.map((row) => row.id),
    );
    const existing = existingRows.map((t) => ({
      date: t.date,
      description: t.description,
      category: t.category,
      bucket: t.bucket,
      entryType: t.entryType,
      amount: t.amount,
      contextNames: existingContextRows
        .filter((context) => context.transactionId === t.id)
        .map((context) => context.name),
    }));
    const rowsWithContexts = preserveMissingContexts(existing, rows);

    if (!commit) {
      // Preview only — the database is never touched here.
      return NextResponse.json({
        ok: true,
        preview: summarizeImport(rowsWithContexts, result),
        diff: diffImport(existing, rowsWithContexts),
      });
    }

    // Only snapshot and replace after a successful non-empty parse. The full
    // database snapshot protects settings and linked feature data in addition
    // to the transaction-level recycle-bin entry created by replacement.
    const backup = await createDatabaseSnapshot("before-import");
    replaceAllTransactions(rowsWithContexts);
    if (wantsJson) {
      return NextResponse.json({
        ok: true,
        imported: rows.length,
        skipped: result.skipped,
        errorCount: result.errors.length,
        tablesFound: result.tablesFound,
        backup: backup.name,
      });
    }
    return redirectTo(
      `/import?success=${encodeURIComponent(`Replaced all data with ${rows.length} transactions`)}&summary=${encodeURIComponent(`Backup: ${backup.name}; tables: ${result.tablesFound.join(", ") || "none"}; skipped ${result.skipped}; errors ${result.errors.length}`)}`,
      303,
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "Import failed";
    return wantsJson
      ? NextResponse.json({ ok: false, error: message }, { status: 400 })
      : redirectError(message);
  }
}
