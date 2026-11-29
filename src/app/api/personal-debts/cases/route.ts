import { NextResponse } from "next/server";
import { isLoggedInFromRequestHeaders } from "@/lib/session";
import { createPersonalDebtCase } from "@/lib/personal-debts";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!(await isLoggedInFromRequestHeaders())) {
    return NextResponse.json({ ok: false, error: "Not authenticated" }, { status: 401 });
  }
  const formData = await request.formData();
  try {
    const debt = createPersonalDebtCase({
      creditor: String(formData.get("creditor") ?? ""),
      description: String(formData.get("description") ?? ""),
      originalAmount: String(formData.get("originalAmount") ?? ""),
      dueDate: String(formData.get("dueDate") ?? ""),
      notes: String(formData.get("notes") ?? ""),
    });
    return NextResponse.json({ ok: true, caseId: debt.id });
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "Could not create debt." },
      { status: 400 },
    );
  }
}
