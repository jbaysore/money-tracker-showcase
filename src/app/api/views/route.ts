import { NextResponse } from "next/server";
import { isLoggedInFromRequestHeaders } from "@/lib/session";
import { deleteSavedView, saveView } from "@/lib/saved-views";

export const dynamic = "force-dynamic";

// Save (create/overwrite by name) or delete a reusable transactions view.
// Always JSON — the saved-views UI posts via fetch.
export async function POST(request: Request) {
  if (!(await isLoggedInFromRequestHeaders())) {
    return NextResponse.json(
      { ok: false, error: "Your session expired. Please log in again." },
      { status: 401 },
    );
  }

  const formData = await request.formData();
  const intent = String(formData.get("intent") ?? "save");

  try {
    if (intent === "delete") {
      const id = Number(formData.get("id"));
      if (!Number.isInteger(id) || id < 1) {
        return NextResponse.json(
          { ok: false, error: "Invalid view id." },
          { status: 400 },
        );
      }
      deleteSavedView(id);
      return NextResponse.json({ ok: true });
    }

    if (intent === "save") {
      saveView(
        String(formData.get("name") ?? ""),
        String(formData.get("query") ?? ""),
      );
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json(
      { ok: false, error: "Unknown view action." },
      { status: 400 },
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Could not save the view.";
    return NextResponse.json({ ok: false, error: message }, { status: 400 });
  }
}
