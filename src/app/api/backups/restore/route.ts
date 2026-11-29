import { NextResponse } from "next/server";
import {
  MAX_BACKUP_BYTES,
  prepareBackup,
  readDatabaseSnapshot,
  restorePreparedBackup,
} from "@/lib/backups";
import { isLoggedInFromRequestHeaders } from "@/lib/session";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: Request) {
  if (!(await isLoggedInFromRequestHeaders())) {
    return NextResponse.json({ ok: false, error: "Not authenticated" }, { status: 401 });
  }

  const formData = await request.formData();
  const mode = String(formData.get("mode") ?? "preview");
  const source = String(formData.get("source") ?? "upload");
  try {
    let buffer: Buffer;
    let sourceName: string;
    if (source === "snapshot") {
      sourceName = String(formData.get("name") ?? "");
      buffer = readDatabaseSnapshot(sourceName);
    } else {
      const file = formData.get("file");
      if (!(file instanceof File) || file.size === 0) {
        throw new Error("Choose a SQLite backup file.");
      }
      if (file.size > MAX_BACKUP_BYTES) throw new Error("Backup exceeds the 250 MB limit.");
      sourceName = file.name || "uploaded-backup.sqlite";
      buffer = Buffer.from(await file.arrayBuffer());
    }

    const prepared = prepareBackup(buffer, sourceName);
    if (mode !== "commit") {
      return NextResponse.json({ ok: true, preview: prepared.preview });
    }
    if (String(formData.get("confirmation") ?? "") !== "RESTORE") {
      throw new Error("Type RESTORE to confirm the database replacement.");
    }

    const result = await restorePreparedBackup(prepared);
    return NextResponse.json({
      ok: true,
      restored: prepared.preview,
      preRestoreSnapshot: result.preRestoreSnapshot,
    });
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "Restore failed." },
      { status: 400 },
    );
  }
}
