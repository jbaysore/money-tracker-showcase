import { verifyPassword } from "@/lib/auth";
import { redirectTo } from "@/lib/http";
import {
  createSessionToken,
  sessionCookieOptions,
  SESSION_COOKIE,
} from "@/lib/session";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const formData = await request.formData();
  const password = String(formData.get("password") ?? "");
  const nextRaw = String(formData.get("next") ?? "/dashboard");
  const next = nextRaw.startsWith("/") ? nextRaw : "/dashboard";

  try {
    if (!verifyPassword(password)) {
      return redirectTo("/login?error=Incorrect%20password", 303);
    }
  } catch {
    return redirectTo("/login?error=Auth%20not%20configured", 303);
  }

  const token = await createSessionToken();
  const response = redirectTo(next, 303);
  response.cookies.set(SESSION_COOKIE, token, sessionCookieOptions());
  return response;
}
