import { NextResponse } from "next/server";
import { isLoggedInFromRequestHeaders } from "@/lib/session";
import { saveSplitGroup } from "@/lib/transactions";
import { splitPartSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

// Divide one purchase (or re-balance an existing split group) into parts that
// sum to the original total. JSON only — the split editor posts via fetch.
export async function POST(request: Request) {
  if (!(await isLoggedInFromRequestHeaders())) {
    return NextResponse.json(
      { ok: false, error: "Your session expired. Please log in again." },
      { status: 401 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid request." },
      { status: 400 },
    );
  }

  const payload = body as {
    replaceIds?: unknown;
    splitGroupId?: unknown;
    parts?: unknown;
  };

  const replaceIds = Array.isArray(payload.replaceIds)
    ? payload.replaceIds.map((v) => Number(v)).filter((n) => Number.isInteger(n) && n > 0)
    : [];
  if (replaceIds.length === 0) {
    return NextResponse.json(
      { ok: false, error: "Missing the transaction to split." },
      { status: 400 },
    );
  }

  const partsResult = Array.isArray(payload.parts)
    ? splitPartSchema.array().safeParse(payload.parts)
    : null;
  if (!partsResult || !partsResult.success) {
    const message =
      partsResult?.error.issues[0]?.message ?? "Each part needs a category, bucket, and amount.";
    return NextResponse.json({ ok: false, error: message }, { status: 400 });
  }

  const splitGroupId =
    typeof payload.splitGroupId === "string" && payload.splitGroupId
      ? payload.splitGroupId
      : undefined;

  try {
    const result = saveSplitGroup(replaceIds, partsResult.data, splitGroupId);
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Could not save the split.";
    return NextResponse.json({ ok: false, error: message }, { status: 400 });
  }
}
