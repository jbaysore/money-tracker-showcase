import { NextResponse } from "next/server";
import {
  createDatabaseSnapshot,
  deleteDatabaseSnapshot,
} from "@/lib/backups";
import { isLoggedInFromRequestHeaders } from "@/lib/session";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: Request) {
  if (!(await isLoggedInFromRequestHeaders())) {
    return NextResponse.json({ ok: false, error: "Not authenticated" }, { status: 401 });
  }
  const formData = await request.formData();
  const intent = String(formData.get("intent") ?? "create");
  try {
    if (intent === "delete") {
      deleteDatabaseSnapshot(String(formData.get("name") ?? ""));
      return NextResponse.json({ ok: true });
    }
    const snapshot = await createDatabaseSnapshot("manual");
    return NextResponse.json({ ok: true, snapshot });
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "Backup action failed." },
      { status: 400 },
    );
  }
}
