import { NextResponse } from "next/server";
import {
  clearSubscriptionDecision,
  saveSubscriptionDecision,
} from "@/lib/recurring-expenses";
import { isLoggedInFromRequestHeaders } from "@/lib/session";

export const dynamic = "force-dynamic";

/**
 * Records the user's verdict on a detected recurring pattern. This only ever
 * writes to `subscription_decisions` — no transaction is created, edited, or
 * labelled by reviewing a suggestion.
 */
export async function POST(request: Request) {
  if (!(await isLoggedInFromRequestHeaders())) {
    return NextResponse.json(
      { ok: false, error: "Not authenticated" },
      { status: 401 },
    );
  }
  const formData = await request.formData();
  const identifier = String(formData.get("identifier") ?? "");
  const intent = String(formData.get("intent") ?? "");

  try {
    if (intent === "reset") {
      clearSubscriptionDecision(identifier);
      return NextResponse.json({ ok: true });
    }
    if (intent !== "confirm" && intent !== "dismiss") {
      return NextResponse.json(
        { ok: false, error: "Unknown decision." },
        { status: 400 },
      );
    }
    saveSubscriptionDecision({
      identifier,
      status: intent === "confirm" ? "confirmed" : "dismissed",
      displayName: formData.get("displayName"),
      cadence: formData.get("cadence"),
      typicalAmount: formData.get("typicalAmount"),
      notes: formData.get("notes"),
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json(
      {
        ok: false,
        error:
          error instanceof Error ? error.message : "Could not save the decision.",
      },
      { status: 400 },
    );
  }
}
