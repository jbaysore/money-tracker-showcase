import { NextResponse } from "next/server";
import { isLoggedInFromRequestHeaders } from "@/lib/session";
import { applyAutomaticLegacyMigration } from "@/lib/reimbursements";

export const dynamic = "force-dynamic";

export async function POST() {
  if (!(await isLoggedInFromRequestHeaders())) {
    return NextResponse.json(
      { ok: false, error: "Not authenticated" },
      { status: 401 },
    );
  }
  try {
    const result = applyAutomaticLegacyMigration();
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Could not automatically migrate transactions.";
    return NextResponse.json({ ok: false, error: message }, { status: 400 });
  }
}
