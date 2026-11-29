import { NextResponse } from "next/server";
import { isLoggedInFromRequestHeaders } from "@/lib/session";
import { createReimbursementCase } from "@/lib/reimbursements";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!(await isLoggedInFromRequestHeaders())) {
    return NextResponse.json(
      { ok: false, error: "Not authenticated" },
      { status: 401 },
    );
  }
  const formData = await request.formData();
  try {
    const reimbursementCase = createReimbursementCase({
      person: String(formData.get("person") ?? ""),
      description: String(formData.get("description") ?? ""),
      dueDate: String(formData.get("dueDate") ?? ""),
      notes: String(formData.get("notes") ?? ""),
    });
    return NextResponse.json({ ok: true, caseId: reimbursementCase.id });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Could not create case.";
    return NextResponse.json({ ok: false, error: message }, { status: 400 });
  }
}
