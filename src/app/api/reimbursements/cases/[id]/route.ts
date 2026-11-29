import { NextResponse } from "next/server";
import { isLoggedInFromRequestHeaders } from "@/lib/session";
import {
  deleteEmptyReimbursementCase,
  setReimbursementWrittenOff,
  updateReimbursementCase,
} from "@/lib/reimbursements";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  if (!(await isLoggedInFromRequestHeaders())) {
    return NextResponse.json(
      { ok: false, error: "Not authenticated" },
      { status: 401 },
    );
  }
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id < 1) {
    return NextResponse.json(
      { ok: false, error: "Invalid case id." },
      { status: 400 },
    );
  }
  const formData = await request.formData();
  const intent = String(formData.get("intent") ?? "update");
  try {
    if (intent === "write-off" || intent === "reopen") {
      const updated = setReimbursementWrittenOff(id, intent === "write-off");
      if (!updated) throw new Error("Reimbursement case not found.");
    } else if (intent === "delete") {
      const deleted = deleteEmptyReimbursementCase(id);
      if (!deleted) throw new Error("Reimbursement case not found.");
    } else {
      const updated = updateReimbursementCase(id, {
        person: String(formData.get("person") ?? ""),
        description: String(formData.get("description") ?? ""),
        dueDate: String(formData.get("dueDate") ?? ""),
        notes: String(formData.get("notes") ?? ""),
      });
      if (!updated) throw new Error("Reimbursement case not found.");
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Could not update case.";
    return NextResponse.json({ ok: false, error: message }, { status: 400 });
  }
}
