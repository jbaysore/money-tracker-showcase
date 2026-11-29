import { NextResponse } from "next/server";
import { isLoggedInFromRequestHeaders } from "@/lib/session";
import {
  createTemplate,
  deleteTemplate,
  postDueTemplate,
  updateTemplate,
} from "@/lib/templates";
import type { TemplateInput } from "@/lib/validation";
import { parseContextIds } from "@/lib/contexts";

export const dynamic = "force-dynamic";

// Create/update, delete, or post-due a transaction template. Always JSON — the
// templates manager posts via fetch.
export async function POST(request: Request) {
  if (!(await isLoggedInFromRequestHeaders())) {
    return NextResponse.json(
      { ok: false, error: "Your session expired. Please log in again." },
      { status: 401 },
    );
  }

  const formData = await request.formData();
  const intent = String(formData.get("intent") ?? "save");
  const idRaw = formData.get("id");
  const id = idRaw != null && idRaw !== "" ? Number(idRaw) : null;

  try {
    if (intent === "delete") {
      if (!id || !Number.isInteger(id)) {
        return NextResponse.json(
          { ok: false, error: "Invalid template id." },
          { status: 400 },
        );
      }
      deleteTemplate(id);
      return NextResponse.json({ ok: true });
    }

    if (intent === "post") {
      if (!id || !Number.isInteger(id)) {
        return NextResponse.json(
          { ok: false, error: "Invalid template id." },
          { status: 400 },
        );
      }
      const result = postDueTemplate(id);
      return NextResponse.json({ ok: true, ...result });
    }

    if (intent === "save") {
      const input = {
        name: String(formData.get("name") ?? ""),
        description: String(formData.get("description") ?? ""),
        category: String(formData.get("category") ?? ""),
        bucket: String(formData.get("bucket") ?? ""),
        entryType: String(formData.get("entryType") ?? ""),
        amount: String(formData.get("amount") ?? ""),
        frequency: String(formData.get("frequency") ?? "none"),
        anchorDate: String(formData.get("anchorDate") ?? ""),
      } as unknown as TemplateInput;
      const contextIds = parseContextIds(formData);
      if (id && Number.isInteger(id)) updateTemplate(id, input, contextIds);
      else createTemplate(input, contextIds);
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json(
      { ok: false, error: "Unknown template action." },
      { status: 400 },
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Could not save the template.";
    return NextResponse.json({ ok: false, error: message }, { status: 400 });
  }
}
