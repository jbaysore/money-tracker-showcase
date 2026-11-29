import { NextResponse, type NextRequest } from "next/server";
import {
  createSessionToken,
  isLoggedInFromRequest,
  sessionCookieOptions,
  SESSION_COOKIE,
} from "@/lib/session";
import {
  demoCspFrameAncestorsHeader,
  isDemoMode,
} from "@/lib/demo";

const PUBLIC_PATHS = new Set(["/login", "/api/auth"]);

/**
 * Financial pages must never sit in a browser/proxy cache — otherwise closing
 * the tab or hitting Back can redisplay account data after the session ended.
 * `no-store` also keeps the page out of the back/forward cache.
 */
function noStore(response: NextResponse) {
  response.headers.set(
    "Cache-Control",
    "no-store, no-cache, must-revalidate, max-age=0",
  );
  response.headers.set("Pragma", "no-cache");
  response.headers.set("Expires", "0");
  return response;
}

function applyDemoHeaders(response: NextResponse) {
  response.headers.set(
    "Content-Security-Policy",
    demoCspFrameAncestorsHeader(),
  );
  response.headers.set("X-Money-Tracker-Mode", "demo");
  response.headers.set("X-Robots-Tag", "noindex, nofollow");
  // Never send X-Frame-Options on the demo — CSP frame-ancestors is the gate.
  response.headers.delete("X-Frame-Options");
  return response;
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Demo sandbox: cookieless guest access (Hub iframe + direct open). Isolation
  // is the safety model — no production data, reset-on-boot. Production auth
  // below is unchanged when MONEY_TRACKER_DEMO is unset. Idle tracking for the
  // periodic reset lives in Node (layouts / health), not here — proxy is Edge.
  if (isDemoMode()) {
    if (
      pathname.startsWith("/_next") ||
      pathname.startsWith("/favicon") ||
      pathname.startsWith("/apple-icon") ||
      pathname.includes(".")
    ) {
      return applyDemoHeaders(NextResponse.next());
    }

    // Skip the login wall entirely; redirect /login into the app.
    if (pathname === "/login" || pathname.startsWith("/login/")) {
      return applyDemoHeaders(
        noStore(NextResponse.redirect(new URL("/dashboard", request.url))),
      );
    }

    return applyDemoHeaders(noStore(NextResponse.next()));
  }

  // Static and PWA assets: no auth, and left cacheable on purpose. Icons and
  // the manifest must stay reachable while logged out or install breaks.
  // `/apple-icon` is listed explicitly because it has no "." to match on.
  if (
    pathname.startsWith("/_next") ||
    pathname.startsWith("/favicon") ||
    pathname.startsWith("/apple-icon") ||
    pathname.includes(".")
  ) {
    return NextResponse.next();
  }

  const isPublic =
    PUBLIC_PATHS.has(pathname) || pathname.startsWith("/login");
  const isLoggedIn = await isLoggedInFromRequest(request);

  if (!isLoggedIn && !isPublic) {
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("next", pathname);
    return noStore(NextResponse.redirect(loginUrl));
  }

  if (isLoggedIn && pathname === "/login") {
    return noStore(NextResponse.redirect(new URL("/dashboard", request.url)));
  }

  const response = noStore(NextResponse.next());

  // Slide the idle window: re-issue the token so the expiry is measured from
  // the last request rather than from login.
  if (isLoggedIn) {
    response.cookies.set(
      SESSION_COOKIE,
      await createSessionToken(),
      sessionCookieOptions(),
    );
  }

  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image).*)"],
};
