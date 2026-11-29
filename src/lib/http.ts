import { NextResponse } from "next/server";

/**
 * Redirect using a *relative* `Location` header.
 *
 * `NextResponse.redirect()` requires an absolute URL, and Route Handlers build
 * one from `request.url`. Behind a reverse proxy (Tailscale Funnel) that
 * resolves to the internal origin, so the browser was told to go to
 * `https://localhost:3000/...` — a dead address from any other machine.
 *
 * A relative `Location` is valid (RFC 7231 §7.1.2) and the browser resolves it
 * against the URL it actually requested, so the same code works on localhost
 * and through the proxy without inspecting `X-Forwarded-*` headers.
 *
 * Next already normalizes middleware redirects to relative, which is why
 * `src/proxy.ts` was never affected and keeps using `NextResponse.redirect`.
 */
export function redirectTo(
  path: string,
  status: 303 | 307 = 307,
): NextResponse {
  return new NextResponse(null, { status, headers: { Location: path } });
}
