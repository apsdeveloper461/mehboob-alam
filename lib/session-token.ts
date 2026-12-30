import { hkdfSync } from "node:crypto";
import { jwtVerify, SignJWT, type JWTPayload } from "jose";

/**
 * Signed tokens (JWT, HS256 via jose) for the admin sign-in. Shared by proxy.ts,
 * which turns away visitors without a valid token before a page renders, and by
 * lib/auth.ts, which also checks the session row in Supabase.
 *
 * The signing key is derived from ADMIN_PASSWORD_HASH, so setting a new password
 * (npm run admin:password) makes every token ever issued worthless at once.
 */

const secure = process.env.NODE_ENV === "production";

/**
 * `__Host-` makes the browser refuse the cookie unless it is Secure, set for the
 * whole site (Path=/) and tied to this exact host (no Domain), so a subdomain
 * can never plant or read it. Local http development can't use the prefix.
 */
export const SESSION_COOKIE = secure ? "__Host-portfolio_admin" : "portfolio_admin_dev";
/** Lives five minutes, between a correct password and a correct two-step code. */
export const PENDING_COOKIE = secure ? "__Host-portfolio_pending" : "portfolio_pending_dev";
/** The cookie of the old (before 2027) sign-in, cleared when it is seen. */
export const LEGACY_COOKIE = "portfolio_admin";

export const cookieOptions = (expires: Date) =>
  ({ httpOnly: true, secure, sameSite: "strict", path: "/", expires }) as const;

const ISSUER = "portfolio-cms";
type Purpose = "session" | "two-step";

function key(purpose: Purpose): Uint8Array | null {
  const hash = process.env.ADMIN_PASSWORD_HASH ?? "";
  if (!/^scrypt(-login)?:[0-9a-f]{32}:[0-9a-f]{128}$/.test(hash)) return null;
  return new Uint8Array(hkdfSync("sha256", hash, "portfolio-session-v2", purpose, 32));
}

export type SessionClaims = { sid: string; twoStep: boolean };

export async function signToken(purpose: Purpose, claims: Record<string, unknown>, expires: Date): Promise<string> {
  const secret = key(purpose);
  if (!secret) throw new Error("No admin password is set.");
  return new SignJWT(claims)
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setIssuer(ISSUER)
    .setAudience(purpose)
    .setIssuedAt()
    .setExpirationTime(expires)
    .sign(secret);
}

/** The token's claims if its signature, audience and expiry all check out, otherwise null. */
export async function readToken(purpose: Purpose, token: string | undefined): Promise<JWTPayload | null> {
  const secret = key(purpose);
  if (!secret || !token || token.length > 2048) return null;
  try {
    const { payload } = await jwtVerify(token, secret, { issuer: ISSUER, audience: purpose, algorithms: ["HS256"] });
    return payload;
  } catch {
    return null;
  }
}

export async function readSession(token: string | undefined): Promise<SessionClaims | null> {
  const payload = await readToken("session", token);
  if (!payload || typeof payload.sid !== "string" || !/^[0-9a-f-]{36}$/.test(payload.sid)) return null;
  return { sid: payload.sid, twoStep: payload.twoStep === true };
}
