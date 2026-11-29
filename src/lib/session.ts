import { SignJWT, jwtVerify } from "jose";
import type { NextRequest } from "next/server";
import { isDemoMode } from "@/lib/demo";

export const SESSION_COOKIE = "financial_tracker_session";

function getSecretKey() {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error(
      "SESSION_SECRET must be set to a string of at least 32 characters",
    );
  }
  return new TextEncoder().encode(secret);
}

function cookieSecure() {
  return process.env.COOKIE_SECURE === "true";
}

/**
 * Idle timeout in minutes. The token expires this long after the most recent
 * request; src/proxy.ts slides the window forward on each authenticated
 * request, so "idle" means no requests at all, not time since login.
 */
export function sessionIdleMinutes(): number {
  const raw = Number(process.env.SESSION_IDLE_MINUTES);
  return Number.isFinite(raw) && raw > 0 ? raw : 30;
}

/**
 * Deliberately has no `maxAge`/`expires`: that makes it a *session* cookie,
 * which the browser discards when it closes. Combined with the short token
 * expiry above, closing the browser or walking away both force re-entry of
 * the password. Do not add maxAge here — logout sets it to 0 explicitly.
 */
export function sessionCookieOptions() {
  return {
    httpOnly: true,
    secure: cookieSecure(),
    sameSite: "lax" as const,
    path: "/",
  };
}

export async function createSessionToken(): Promise<string> {
  return new SignJWT({ isLoggedIn: true })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${sessionIdleMinutes()}m`)
    .sign(getSecretKey());
}

export async function verifySessionToken(
  token: string | undefined | null,
): Promise<boolean> {
  if (!token) return false;
  try {
    const { payload } = await jwtVerify(token, getSecretKey());
    return payload.isLoggedIn === true;
  } catch {
    return false;
  }
}

/** Parse a Cookie header value for our session token. */
export function tokenFromCookieHeader(
  cookieHeader: string | null | undefined,
): string | undefined {
  if (!cookieHeader) return undefined;
  for (const part of cookieHeader.split(";")) {
    const [name, ...rest] = part.trim().split("=");
    if (name === SESSION_COOKIE) {
      return decodeURIComponent(rest.join("="));
    }
  }
  return undefined;
}

/**
 * Read session from the incoming Cookie header (Route Handlers / Server Components).
 */
export async function isLoggedInFromRequestHeaders(): Promise<boolean> {
  // Demo sandbox: cookieless guest access. Isolation is the safety model.
  if (isDemoMode()) return true;
  const { headers } = await import("next/headers");
  const headerList = await headers();
  const token = tokenFromCookieHeader(headerList.get("cookie"));
  return verifySessionToken(token);
}

export async function isLoggedInFromRequest(
  request: NextRequest,
): Promise<boolean> {
  if (isDemoMode()) return true;
  return verifySessionToken(request.cookies.get(SESSION_COOKIE)?.value);
}
