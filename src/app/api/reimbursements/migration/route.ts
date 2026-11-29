import { NextResponse } from "next/server";
import { isLoggedInFromRequestHeaders } from "@/lib/session";
import { migrateLegacyTransactions } from "@/lib/reimbursements";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!(await isLoggedInFromRequestHeaders())) {
    return NextResponse.json(
      { ok: false, error: "Not authenticated" },
      { status: 401 },
    );
  }
  const formData = await request.formData();
  const transactionIds = formData
    .getAll("transactionId")
    .map((value) => Number(value));
  try {
    const result = migrateLegacyTransactions(transactionIds, {
      person: String(formData.get("person") ?? ""),
      description: String(formData.get("description") ?? ""),
      dueDate: String(formData.get("dueDate") ?? ""),
      notes: String(formData.get("notes") ?? ""),
    });
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Could not migrate transactions.";
    return NextResponse.json({ ok: false, error: message }, { status: 400 });
  }
}
