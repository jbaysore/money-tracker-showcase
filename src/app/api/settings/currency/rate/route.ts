import { NextResponse } from "next/server";
import { refreshExchangeRate } from "@/lib/currency-settings";
import { isLoggedInFromRequestHeaders } from "@/lib/session";

export const dynamic = "force-dynamic";

/**
 * Re-fetches the live rate for the currently configured pair. Display-only:
 * nothing about the stored transaction amounts changes.
 */
export async function POST() {
  if (!(await isLoggedInFromRequestHeaders())) {
    return NextResponse.json({ ok: false, error: "Not authenticated" }, { status: 401 });
  }
  try {
    const settings = await refreshExchangeRate();
    return NextResponse.json({ ok: true, settings });
  } catch (error) {
    return NextResponse.json(
      {
        ok: false,
        error:
          error instanceof Error ? error.message : "Could not refresh the exchange rate.",
      },
      { status: 502 },
    );
  }
}
