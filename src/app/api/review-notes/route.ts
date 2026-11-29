import { NextResponse } from "next/server";
import { createReviewNote } from "@/lib/review-notes";
import { isLoggedInFromRequestHeaders } from "@/lib/session";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!(await isLoggedInFromRequestHeaders())) {
    return NextResponse.json(
      { ok: false, error: "Not authenticated" },
      { status: 401 },
    );
  }
  const formData = await request.formData();
  try {
    const note = createReviewNote({
      title: String(formData.get("title") ?? ""),
      details: String(formData.get("details") ?? ""),
      reviewDate: String(formData.get("reviewDate") ?? ""),
      transactionId: String(formData.get("transactionId") ?? ""),
    });
    return NextResponse.json({ ok: true, noteId: note.id });
  } catch (error) {
    return NextResponse.json(
      {
        ok: false,
        error:
          error instanceof Error ? error.message : "Could not create note.",
      },
      { status: 400 },
    );
  }
}
