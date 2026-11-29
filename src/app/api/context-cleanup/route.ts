import { NextResponse } from "next/server";
import { isLoggedInFromRequestHeaders } from "@/lib/session";
import {
  applyContextCleanup,
  previewContextCleanup,
  type ContextCleanupAssignment,
} from "@/lib/context-cleanup";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!(await isLoggedInFromRequestHeaders())) {
    return NextResponse.json(
      { ok: false, error: "Your session expired. Please log in again." },
      { status: 401 },
    );
  }

  try {
    const body = (await request.json()) as {
      mode?: string;
      sourceCategory?: string;
      contextId?: number;
      assignments?: ContextCleanupAssignment[];
    };
    const sourceCategory = String(body.sourceCategory ?? "");
    const contextId = Number(body.contextId);
    if (body.mode === "preview") {
      return NextResponse.json({
        ok: true,
        preview: previewContextCleanup(sourceCategory, contextId),
      });
    }
    if (body.mode === "apply") {
      return NextResponse.json({
        ok: true,
        result: applyContextCleanup(
          sourceCategory,
          contextId,
          Array.isArray(body.assignments) ? body.assignments : [],
        ),
      });
    }
    return NextResponse.json(
      { ok: false, error: "Unknown cleanup action." },
      { status: 400 },
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Could not clean up transactions.";
    return NextResponse.json({ ok: false, error: message }, { status: 400 });
  }
}
