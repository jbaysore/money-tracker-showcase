import { NextResponse } from "next/server";
import { redirectTo } from "@/lib/http";
import { isLoggedInFromRequestHeaders } from "@/lib/session";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  // The settings menu posts via fetch with `Accept: application/json` so the
  // theme applies without leaving the current page. A plain form POST (no JS)
  // falls back to a redirect.
  const wantsJson =
    request.headers.get("accept")?.includes("application/json") ?? false;

  if (!(await isLoggedInFromRequestHeaders())) {
    return wantsJson
      ? NextResponse.json({ ok: false, error: "Not authenticated" }, { status: 401 })
      : redirectTo("/login");
  }

  const formData = await request.formData();
  const theme = String(formData.get("theme") || "") === "light" ? "light" : "dark";

  const response = wantsJson
    ? NextResponse.json({ ok: true, theme })
    : redirectTo("/dashboard", 303);
  response.cookies.set("theme", theme, {
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 365, // 1 year
  });
  return response;
}
