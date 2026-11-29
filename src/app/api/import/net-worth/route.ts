import { NextResponse } from "next/server";
import { redirectTo } from "@/lib/http";
import { isLoggedInFromRequestHeaders } from "@/lib/session";
import { parseNetWorthWorkbook } from "@/lib/import-net-worth";
import { replaceAllNetWorth } from "@/lib/net-worth";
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

  const formData = await request.formData();
  const mode = String(
    formData.get("mode") ?? (wantsJson ? "preview" : "commit"),
  );
  const commit = mode === "commit";

  const redirectError = (message: string) =>
    redirectTo(`/import?nwError=${encodeURIComponent(message)}`, 303);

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
    const parsed = parseNetWorthWorkbook(buffer);
    if (parsed.snapshots.length === 0) {
      const message =
        parsed.preview.errors[0]?.message ??
        "No valid net worth snapshots found";
      return wantsJson
        ? NextResponse.json({ ok: false, error: message }, { status: 400 })
        : redirectError(message);
    }

    if (!commit) {
      return NextResponse.json({
        ok: true,
        preview: parsed.preview,
      });
    }

    const backup = await createDatabaseSnapshot("before-net-worth-import");
    replaceAllNetWorth({
      accounts: parsed.accounts,
      snapshots: parsed.snapshots,
    });
    if (wantsJson) {
      return NextResponse.json({
        ok: true,
        imported: parsed.preview.snapshotCount,
        accountCount: parsed.preview.accountCount,
        skipped: parsed.preview.skipped,
        errorCount: parsed.preview.errors.length,
        backup: backup.name,
      });
    }
    return redirectTo(
      `/import?nwSuccess=${encodeURIComponent(`Imported ${parsed.preview.snapshotCount} net worth snapshots`)}&nwSummary=${encodeURIComponent(`Backup: ${backup.name}; accounts: ${parsed.preview.accountCount}; skipped ${parsed.preview.skipped}; errors ${parsed.preview.errors.length}`)}`,
      303,
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "Import failed";
    return wantsJson
      ? NextResponse.json({ ok: false, error: message }, { status: 400 })
      : redirectError(message);
  }
}
