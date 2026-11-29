import { NextResponse } from "next/server";
import { isLoggedInFromRequestHeaders } from "@/lib/session";
import {
  deleteEmptyPersonalDebtCase,
  setPersonalDebtForgiven,
  updatePersonalDebtCase,
} from "@/lib/personal-debts";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  if (!(await isLoggedInFromRequestHeaders())) {
    return NextResponse.json({ ok: false, error: "Not authenticated" }, { status: 401 });
  }
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id < 1) {
    return NextResponse.json({ ok: false, error: "Invalid debt id." }, { status: 400 });
  }
  const formData = await request.formData();
  const intent = String(formData.get("intent") ?? "update");
  try {
    if (intent === "forgive" || intent === "reopen") {
      if (!setPersonalDebtForgiven(id, intent === "forgive")) {
        throw new Error("Personal debt not found.");
      }
    } else if (intent === "delete") {
      if (!deleteEmptyPersonalDebtCase(id)) throw new Error("Personal debt not found.");
    } else {
      if (
        !updatePersonalDebtCase(id, {
          creditor: String(formData.get("creditor") ?? ""),
          description: String(formData.get("description") ?? ""),
          originalAmount: String(formData.get("originalAmount") ?? ""),
          dueDate: String(formData.get("dueDate") ?? ""),
          notes: String(formData.get("notes") ?? ""),
        })
      ) {
        throw new Error("Personal debt not found.");
      }
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "Could not update debt." },
      { status: 400 },
    );
  }
}
