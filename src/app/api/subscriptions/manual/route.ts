import { NextResponse } from "next/server";
import {
  createManualSubscription,
  deleteManualSubscription,
  updateManualSubscription,
} from "@/lib/manual-subscriptions";
import { isLoggedInFromRequestHeaders } from "@/lib/session";

export const dynamic = "force-dynamic";

/**
 * Creates, updates, or removes a hand-entered subscription. Linking a charge
 * never edits the transaction itself — the link lives in its own table.
 */
export async function POST(request: Request) {
  if (!(await isLoggedInFromRequestHeaders())) {
    return NextResponse.json(
      { ok: false, error: "Not authenticated" },
      { status: 401 },
    );
  }
  const formData = await request.formData();
  const intent = String(formData.get("intent") ?? "create");
  const rawId = Number(String(formData.get("id") ?? ""));
  const id = Number.isInteger(rawId) && rawId > 0 ? rawId : null;

  try {
    if (intent === "delete") {
      if (id == null) throw new Error("Unknown subscription.");
      deleteManualSubscription(id);
      return NextResponse.json({ ok: true });
    }

    const input = {
      name: formData.get("name"),
      cadence: formData.get("cadence"),
      startDate: formData.get("startDate"),
      endDate: formData.get("endDate"),
      active: formData.get("active"),
      typicalAmount: formData.get("typicalAmount"),
      notes: formData.get("notes"),
      transactionIds: formData.getAll("transactionId"),
    };

    if (intent === "update") {
      if (id == null) throw new Error("Unknown subscription.");
      const updated = updateManualSubscription(id, input);
      return NextResponse.json({ ok: true, id: updated.id });
    }
    const created = createManualSubscription(input);
    return NextResponse.json({ ok: true, id: created.id });
  } catch (error) {
    return NextResponse.json(
      {
        ok: false,
        error:
          error instanceof Error
            ? error.message
            : "Could not save the subscription.",
      },
      { status: 400 },
    );
  }
}
