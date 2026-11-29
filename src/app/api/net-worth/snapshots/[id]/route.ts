import { NextResponse } from "next/server";
import { isLoggedInFromRequestHeaders } from "@/lib/session";
import { deleteNetWorthSnapshot, saveNetWorthSnapshot } from "@/lib/net-worth";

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
    return NextResponse.json({ ok: false, error: "Invalid snapshot id." }, { status: 400 });
  }
  const contentType = request.headers.get("content-type") ?? "";
  try {
    if (contentType.includes("application/json")) {
      const body = (await request.json()) as {
        intent?: string;
        date?: string;
        balances?: Array<{ accountId: number; amount: string }>;
      };
      if (body.intent === "delete") {
        if (!deleteNetWorthSnapshot(id)) throw new Error("Snapshot not found.");
        return NextResponse.json({ ok: true });
      }
      const snapshotId = saveNetWorthSnapshot({
        date: String(body.date ?? ""),
        snapshotId: id,
        balances: Array.isArray(body.balances) ? body.balances : [],
      });
      return NextResponse.json({ ok: true, snapshotId });
    }
    const formData = await request.formData();
    if (String(formData.get("intent") ?? "") === "delete") {
      if (!deleteNetWorthSnapshot(id)) throw new Error("Snapshot not found.");
      return NextResponse.json({ ok: true });
    }
    throw new Error("Unsupported snapshot update.");
  } catch (error) {
    return NextResponse.json(
      {
        ok: false,
        error:
          error instanceof Error ? error.message : "Could not update snapshot.",
      },
      { status: 400 },
    );
  }
}
