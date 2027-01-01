import { createHash } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { readSession, SESSION_COOKIE } from "@/lib/session-token";
import { THEME_SCRIPT } from "@/lib/theme";

/**
 * Runs before every /admin and /portal request (Next.js 16 calls middleware "proxy").
 *
 * 1. Turns away anyone without a valid signed admin token before an admin page
 *    renders. The pages still check the session row in Supabase, which this can't
 *    see, so a signed-out device is stopped there too. Portal pages check their
 *    own sign-in, which lives only in Supabase.
 * 2. Gives each admin and portal page a strict Content Security Policy with a fresh nonce:
 *    only scripts Next.js marks with that nonce (and the known theme script) run,
 *    so injected markup can't run code even if it got onto the page.
 *
 * The public pages are built ahead of time and can't carry a nonce; they get a
 * fixed policy from next.config.ts instead.
 */

const dev = process.env.NODE_ENV === "development";
const themeHash = `'sha256-${createHash("sha256").update(THEME_SCRIPT).digest("base64")}'`;

function adminPolicy(nonce: string) {
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic' ${themeHash}${dev ? " 'unsafe-eval'" : ""}`,
    // Components set inline styles (charts, menus, toasts), which can't carry a nonce.
    // Email previews draw the email as mail apps will: Mona Sans from Google Fonts, and a
    // logo that may live on another https site.
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "img-src 'self' data: blob: https:",
    "font-src 'self' data: https://fonts.gstatic.com",
    "media-src 'self' blob:",
    // GitHub's API for the import page; the dev server's live reload.
    `connect-src 'self' https://api.github.com${dev ? " ws: wss:" : ""}`,
    // Project previews can show a YouTube film.
    "frame-src https://www.youtube-nocookie.com",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...(dev ? [] : ["upgrade-insecure-requests"]),
  ].join("; ");
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const portal = pathname === "/portal" || pathname.startsWith("/portal/");
  const open = portal || pathname === "/admin/login" || pathname.startsWith("/admin/login/");

  // Page loads without a valid token go to the sign-in page. Server actions and
  // other requests carry on: they check the session themselves and answer properly.
  if (!open && request.method === "GET" && !(await readSession(request.cookies.get(SESSION_COOKIE)?.value))) {
    return NextResponse.redirect(new URL("/admin/login", request.url));
  }

  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const policy = adminPolicy(nonce);
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", policy);
  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("Content-Security-Policy", policy);
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

export const config = {
  matcher: ["/admin", "/admin/:path*", "/portal", "/portal/:path*"],
};
