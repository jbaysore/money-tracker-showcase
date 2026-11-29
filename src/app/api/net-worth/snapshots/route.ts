import { NextResponse } from "next/server";
import { isLoggedInFromRequestHeaders } from "@/lib/session";
import { saveNetWorthSnapshot } from "@/lib/net-worth";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!(await isLoggedInFromRequestHeaders())) {
    return NextResponse.json({ ok: false, error: "Not authenticated" }, { status: 401 });
  }
  try {
    const body = (await request.json()) as {
      date?: string;
      snapshotId?: number;
      balances?: Array<{ accountId: number; amount: string }>;
    };
    const snapshotId = saveNetWorthSnapshot({
      date: String(body.date ?? ""),
      snapshotId: body.snapshotId,
      balances: Array.isArray(body.balances) ? body.balances : [],
    });
    return NextResponse.json({ ok: true, snapshotId });
  } catch (error) {
    return NextResponse.json(
      {
        ok: false,
        error:
          error instanceof Error ? error.message : "Could not save snapshot.",
      },
      { status: 400 },
    );
  }
}
