import { NextResponse } from "next/server";
import { isLoggedInFromRequestHeaders } from "@/lib/session";
import { restoreUndo, setRetentionHours } from "@/lib/undo";

export const dynamic = "force-dynamic";

// Restore a recycle-bin item, or change the retention window. Always JSON.
export async function POST(request: Request) {
  if (!(await isLoggedInFromRequestHeaders())) {
    return NextResponse.json(
      { ok: false, error: "Your session expired. Please log in again." },
      { status: 401 },
    );
  }

  const formData = await request.formData();
  const intent = String(formData.get("intent") ?? "");

  try {
    if (intent === "restore") {
      const id = Number(formData.get("id"));
      if (!Number.isInteger(id) || id < 1) {
        return NextResponse.json(
          { ok: false, error: "Invalid item id." },
          { status: 400 },
        );
      }
      const result = restoreUndo(id);
      return NextResponse.json({ ok: true, ...result });
    }

    if (intent === "set-retention") {
      const hours = Number(formData.get("hours"));
      if (!Number.isFinite(hours) || hours <= 0) {
        return NextResponse.json(
          { ok: false, error: "Invalid retention." },
          { status: 400 },
        );
      }
      const saved = setRetentionHours(hours);
      return NextResponse.json({ ok: true, hours: saved });
    }

    return NextResponse.json(
      { ok: false, error: "Unknown action." },
      { status: 400 },
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Could not complete the action.";
    return NextResponse.json({ ok: false, error: message }, { status: 400 });
  }
}
