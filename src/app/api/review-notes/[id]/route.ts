import { NextResponse } from "next/server";
import {
  deleteReviewNote,
  setReviewNoteCompleted,
  updateReviewNote,
} from "@/lib/review-notes";
import { isLoggedInFromRequestHeaders } from "@/lib/session";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  if (!(await isLoggedInFromRequestHeaders())) {
    return NextResponse.json(
      { ok: false, error: "Not authenticated" },
      { status: 401 },
    );
  }
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id < 1) {
    return NextResponse.json(
      { ok: false, error: "Invalid note id." },
      { status: 400 },
    );
  }

  const formData = await request.formData();
  const intent = String(formData.get("intent") ?? "update");
  try {
    let result;
    if (intent === "complete" || intent === "reopen") {
      result = setReviewNoteCompleted(id, intent === "complete");
    } else if (intent === "delete") {
      result = deleteReviewNote(id);
    } else {
      result = updateReviewNote(id, {
        title: String(formData.get("title") ?? ""),
        details: String(formData.get("details") ?? ""),
        reviewDate: String(formData.get("reviewDate") ?? ""),
        transactionId: String(formData.get("transactionId") ?? ""),
      });
    }
    if (!result) throw new Error("Review note not found.");
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json(
      {
        ok: false,
        error:
          error instanceof Error ? error.message : "Could not update note.",
      },
      { status: 400 },
    );
  }
}
