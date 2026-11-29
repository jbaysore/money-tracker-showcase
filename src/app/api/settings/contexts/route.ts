import { NextResponse } from "next/server";
import { isLoggedInFromRequestHeaders } from "@/lib/session";
import {
  createContext,
  mergeContext,
  renameContext,
  setContextArchived,
} from "@/lib/contexts";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!(await isLoggedInFromRequestHeaders())) {
    return NextResponse.json(
      { ok: false, error: "Not authenticated" },
      { status: 401 },
    );
  }
  const formData = await request.formData();
  const intent = String(formData.get("intent") ?? "");
  const id = Number(formData.get("id"));
  const targetId = Number(formData.get("targetId"));
  const name = String(formData.get("name") ?? "");

  try {
    switch (intent) {
      case "create":
        return NextResponse.json({ ok: true, context: createContext(name) });
      case "rename":
        return NextResponse.json({ ok: true, context: renameContext(id, name) });
      case "merge":
        return NextResponse.json({ ok: true, result: mergeContext(id, targetId) });
      case "archive":
        return NextResponse.json({ ok: true, context: setContextArchived(id, true) });
      case "restore":
        return NextResponse.json({ ok: true, context: setContextArchived(id, false) });
      default:
        return NextResponse.json(
          { ok: false, error: "Unknown context action." },
          { status: 400 },
        );
    }
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Could not update context.";
    return NextResponse.json({ ok: false, error: message }, { status: 400 });
  }
}
