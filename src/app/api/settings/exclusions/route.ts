import { NextResponse } from "next/server";
import { redirectTo } from "@/lib/http";
import { isLoggedInFromRequestHeaders } from "@/lib/session";
import { setExcludedCategories } from "@/lib/exclusions";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  // The settings menu posts via fetch with `Accept: application/json` so it can
  // save without leaving the current page. A plain form POST (no JS) falls back
  // to a redirect.
  const wantsJson =
    request.headers.get("accept")?.includes("application/json") ?? false;

  if (!(await isLoggedInFromRequestHeaders())) {
    return wantsJson
      ? NextResponse.json({ ok: false, error: "Not authenticated" }, { status: 401 })
      : redirectTo("/login");
  }

  const formData = await request.formData();
  const selected = formData
    .getAll("excluded")
    .map((v) => String(v))
    .filter(Boolean);

  try {
    setExcludedCategories(selected);
    return wantsJson
      ? NextResponse.json({ ok: true })
      : redirectTo("/dashboard", 303);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Could not save exclusions";
    return wantsJson
      ? NextResponse.json({ ok: false, error: message }, { status: 400 })
      : redirectTo("/dashboard", 303);
  }
}
