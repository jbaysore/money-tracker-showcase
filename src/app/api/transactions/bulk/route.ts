import { NextResponse } from "next/server";
import { isLoggedInFromRequestHeaders } from "@/lib/session";
import {
  bulkDeleteTransactions,
  bulkSetBucket,
  bulkSetCategory,
  bulkSetReviewed,
} from "@/lib/transactions";
import {
  bulkAddContext,
  bulkRemoveContext,
  bulkReplaceContexts,
} from "@/lib/contexts";

export const dynamic = "force-dynamic";

// Bulk actions from the multi-select toolbar in the transactions table. Always
// JSON (the toolbar posts via fetch).
export async function POST(request: Request) {
  if (!(await isLoggedInFromRequestHeaders())) {
    return NextResponse.json(
      { ok: false, error: "Your session expired. Please log in again." },
      { status: 401 },
    );
  }

  const formData = await request.formData();
  const action = String(formData.get("action") ?? "");
  const value = String(formData.get("value") ?? "");
  const ids = formData
    .getAll("ids")
    .map((raw) => Number(raw))
    .filter((n) => Number.isInteger(n) && n > 0);

  if (ids.length === 0) {
    return NextResponse.json(
      { ok: false, error: "No transactions selected." },
      { status: 400 },
    );
  }

  try {
    switch (action) {
      case "recategorize":
        bulkSetCategory(ids, value);
        break;
      case "set-bucket":
        bulkSetBucket(ids, value);
        break;
      case "add-context":
        bulkAddContext(ids, Number(value));
        break;
      case "remove-context":
        bulkRemoveContext(ids, Number(value));
        break;
      case "replace-contexts":
        bulkReplaceContexts(ids, [Number(value)]);
        break;
      case "clear-contexts":
        bulkReplaceContexts(ids, []);
        break;
      case "review":
        bulkSetReviewed(ids, true);
        break;
      case "unreview":
        bulkSetReviewed(ids, false);
        break;
      case "delete":
        bulkDeleteTransactions(ids);
        break;
      default:
        return NextResponse.json(
          { ok: false, error: "Unknown bulk action." },
          { status: 400 },
        );
    }
    return NextResponse.json({ ok: true, count: ids.length });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Could not apply the change.";
    return NextResponse.json({ ok: false, error: message }, { status: 400 });
  }
}
