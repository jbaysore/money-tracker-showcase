import { NextResponse } from "next/server";
import { isLoggedInFromRequestHeaders } from "@/lib/session";
import {
  deleteNetWorthAccount,
  moveNetWorthAccount,
  setNetWorthAccountArchived,
  updateNetWorthAccount,
} from "@/lib/net-worth";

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
    return NextResponse.json({ ok: false, error: "Invalid account id." }, { status: 400 });
  }
  const formData = await request.formData();
  const intent = String(formData.get("intent") ?? "update");
  try {
    if (intent === "archive" || intent === "restore") {
      if (!setNetWorthAccountArchived(id, intent === "archive")) {
        throw new Error("Account not found.");
      }
    } else if (intent === "delete") {
      if (!deleteNetWorthAccount(id)) throw new Error("Account not found.");
    } else if (intent === "move") {
      const direction = String(formData.get("direction") ?? "");
      if (direction !== "up" && direction !== "down") {
        throw new Error("Choose a direction.");
      }
      if (!moveNetWorthAccount(id, direction)) throw new Error("Account not found.");
    } else {
      if (
        !updateNetWorthAccount(id, {
          name: String(formData.get("name") ?? ""),
          institution: String(formData.get("institution") ?? ""),
          type: String(formData.get("type") ?? ""),
        })
      ) {
        throw new Error("Account not found.");
      }
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json(
      {
        ok: false,
        error:
          error instanceof Error ? error.message : "Could not update account.",
      },
      { status: 400 },
    );
  }
}
