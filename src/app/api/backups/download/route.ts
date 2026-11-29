import { NextResponse } from "next/server";
import {
  currentBackupFilename,
  readDatabaseSnapshot,
  serializeCurrentDatabase,
} from "@/lib/backups";
import { isLoggedInFromRequestHeaders } from "@/lib/session";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: Request) {
  if (!(await isLoggedInFromRequestHeaders())) {
    return NextResponse.json({ ok: false, error: "Not authenticated" }, { status: 401 });
  }
  try {
    const snapshot = new URL(request.url).searchParams.get("snapshot");
    const buffer = snapshot
      ? readDatabaseSnapshot(snapshot)
      : serializeCurrentDatabase();
    const filename = snapshot ?? currentBackupFilename();
    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        "Content-Type": "application/vnd.sqlite3",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Content-Length": String(buffer.length),
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "Could not download backup." },
      { status: 404 },
    );
  }
}
