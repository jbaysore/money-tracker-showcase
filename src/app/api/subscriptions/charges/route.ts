import { NextResponse } from "next/server";
import { listSubscriptionChargeOptions } from "@/lib/manual-subscriptions";
import { isLoggedInFromRequestHeaders } from "@/lib/session";

export const dynamic = "force-dynamic";

/**
 * Candidate charges for the manual-subscription picker. Loaded on demand so
 * the Subscriptions page does not ship the whole spending history on every
 * visit, and filtered server-side so a long history stays searchable.
 */
export async function GET(request: Request) {
  if (!(await isLoggedInFromRequestHeaders())) {
    return NextResponse.json(
      { ok: false, error: "Not authenticated" },
      { status: 401 },
    );
  }
  const url = new URL(request.url);
  const charges = listSubscriptionChargeOptions({
    from: url.searchParams.get("from") ?? undefined,
    search: url.searchParams.get("q") ?? undefined,
  });
  return NextResponse.json({ ok: true, charges });
}
