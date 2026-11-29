import { NextResponse } from "next/server";
import { isLoggedInFromRequestHeaders } from "@/lib/session";
import { createNetWorthAccount } from "@/lib/net-worth";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!(await isLoggedInFromRequestHeaders())) {
    return NextResponse.json({ ok: false, error: "Not authenticated" }, { status: 401 });
  }
  const formData = await request.formData();
  try {
    const account = createNetWorthAccount({
      name: String(formData.get("name") ?? ""),
      institution: String(formData.get("institution") ?? ""),
      type: String(formData.get("type") ?? ""),
    });
    return NextResponse.json({ ok: true, accountId: account.id });
  } catch (error) {
    return NextResponse.json(
      {
        ok: false,
        error:
          error instanceof Error ? error.message : "Could not create account.",
      },
      { status: 400 },
    );
  }
}
