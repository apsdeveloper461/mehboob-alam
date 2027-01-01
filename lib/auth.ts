import "server-only";
import { createHash, scryptSync, timingSafeEqual } from "node:crypto";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { supabase, supabaseConnected } from "./supabase";
import { cookieOptions, LEGACY_COOKIE, PENDING_COOKIE, readSession, readToken, SESSION_COOKIE, signToken } from "./session-token";

const SESSION_DAYS = 14;
const PENDING_MINUTES = 5;
/** last_seen_at is written at most this often, so clicking around doesn't write on every page. */
const TOUCH_MINUTES = 10;

/**
 * Set with `npm run admin:password`. Format: scrypt-login:<salt hex>:<hash hex>
 * The hash covers the email and the password together, so neither can be read
 * from the setting. "scrypt" on its own is the older kind, made from a password only.
 */
const passwordHash = () => process.env.ADMIN_PASSWORD_HASH ?? "";

export const passwordIsSet = () => /^scrypt(-login)?:[0-9a-f]{32}:[0-9a-f]{128}$/.test(passwordHash());

export function verifyLogin(email: string, password: string): boolean {
  if (!passwordIsSet()) return false;
  const [kind, salt, hash] = passwordHash().split(":");
  const expected = Buffer.from(hash, "hex");
  const typed = password.normalize("NFKC");
  const secret = kind === "scrypt-login" ? `${email.trim().toLowerCase()}\n${typed}` : typed;
  const actual = scryptSync(secret, Buffer.from(salt, "hex"), 64);
  return timingSafeEqual(actual, expected);
}

/* ---------------------------------------------------------------- Sessions */

export type Session = {
  id: string;
  createdAt: string;
  lastSeenAt: string;
  expiresAt: string;
  twoStep: boolean;
  device: string;
  current: boolean;
};

type Row = { id: string; created_at: string; last_seen_at: string; expires_at: string; revoked_at: string | null; two_step: boolean; device: string };

/** "Chrome on Windows", from the browser's user agent. The full string is never kept. */
export function describeDevice(agent: string): string {
  const browser =
    /Edg\//.test(agent) ? "Edge" : /OPR\//.test(agent) ? "Opera" : /Firefox\//.test(agent) ? "Firefox" : /Chrome\//.test(agent) ? "Chrome" : /Safari\//.test(agent) ? "Safari" : "A browser";
  const system =
    /iPhone|iPad/.test(agent) ? "iPhone or iPad" : /Android/.test(agent) ? "Android" : /Windows/.test(agent) ? "Windows" : /Mac OS X/.test(agent) ? "Mac" : /Linux/.test(agent) ? "Linux" : "";
  return system ? `${browser} on ${system}` : browser;
}

async function requestFacts() {
  const h = await headers();
  const ip = h.get("x-real-ip") ?? h.get("x-forwarded-for")?.split(",")[0].trim() ?? "";
  return {
    device: describeDevice(h.get("user-agent") ?? ""),
    ipHash: ip ? createHash("sha256").update(`admin-session:${ip}`).digest("hex").slice(0, 32) : "",
  };
}

/** Signs this browser in: a new row in admin_sessions, and a signed token naming it in a __Host- cookie. */
export async function startSession({ twoStep }: { twoStep: boolean }) {
  const expires = new Date(Date.now() + SESSION_DAYS * 86_400_000);
  const facts = await requestFacts();
  const { data, error } = await supabase()
    .from("admin_sessions")
    .insert({ expires_at: expires.toISOString(), two_step: twoStep, device: facts.device, ip_hash: facts.ipHash })
    .select("id")
    .single();
  if (error || !data) throw new Error(`Couldn't start the session. ${error?.message ?? ""}`.trim());
  const jar = await cookies();
  jar.set(SESSION_COOKIE, await signToken("session", { sid: data.id, twoStep }, expires), cookieOptions(expires));
  jar.delete(PENDING_COOKIE);
  jar.set(LEGACY_COOKIE, "", { path: "/admin", maxAge: 0 });
}

/**
 * The signed-in session, checked twice: the token's signature and expiry, then
 * its row in Supabase (not signed out, not expired). Run once per request.
 */
const currentSession = cache(async (): Promise<{ id: string; twoStep: boolean } | null> => {
  if (!passwordIsSet() || !supabaseConnected()) return null;
  const claims = await readSession((await cookies()).get(SESSION_COOKIE)?.value);
  if (!claims) return null;
  const { data } = await supabase().from("admin_sessions").select("id, last_seen_at, expires_at, revoked_at, two_step").eq("id", claims.sid).maybeSingle<Row>();
  if (!data || data.revoked_at || new Date(data.expires_at).getTime() <= Date.now()) return null;
  if (Date.now() - new Date(data.last_seen_at).getTime() > TOUCH_MINUTES * 60_000) {
    await supabase().from("admin_sessions").update({ last_seen_at: new Date().toISOString() }).eq("id", data.id);
  }
  return { id: data.id, twoStep: data.two_step };
});

export async function isAdmin(): Promise<boolean> {
  return (await currentSession()) !== null;
}

/** Call at the top of every admin page and action. */
export async function requireAdmin() {
  if (!(await isAdmin())) redirect("/admin/login");
}

/** Signs this browser out: its row is marked signed out and the cookie removed. */
export async function endSession() {
  const jar = await cookies();
  const claims = await readSession(jar.get(SESSION_COOKIE)?.value);
  if (claims && supabaseConnected()) {
    await supabase().from("admin_sessions").update({ revoked_at: new Date().toISOString() }).eq("id", claims.sid).is("revoked_at", null);
  }
  jar.delete(SESSION_COOKIE);
  jar.delete(PENDING_COOKIE);
  jar.set(LEGACY_COOKIE, "", { path: "/admin", maxAge: 0 });
}

/** Every device that is signed in now, this one first. */
export async function listSessions(): Promise<Session[]> {
  await requireAdmin();
  const me = await currentSession();
  const { data, error } = await supabase()
    .from("admin_sessions")
    .select("id, created_at, last_seen_at, expires_at, revoked_at, two_step, device")
    .is("revoked_at", null)
    .gt("expires_at", new Date().toISOString())
    .order("last_seen_at", { ascending: false })
    .limit(50)
    .returns<Row[]>();
  if (error) throw new Error(error.message);
  return (data ?? [])
    .map((r) => ({ id: r.id, createdAt: r.created_at, lastSeenAt: r.last_seen_at, expiresAt: r.expires_at, twoStep: r.two_step, device: r.device || "A browser", current: r.id === me?.id }))
    .sort((a, b) => Number(b.current) - Number(a.current));
}

/** Signs out one device, every other device, or every device including this one. */
export async function revokeSessions(which: { id: string } | "others" | "all") {
  await requireAdmin();
  const me = await currentSession();
  let query = supabase().from("admin_sessions").update({ revoked_at: new Date().toISOString() }).is("revoked_at", null);
  if (which === "others") query = query.neq("id", me!.id);
  else if (which !== "all") query = query.eq("id", which.id);
  const { error } = await query;
  if (error) throw new Error(error.message);
  if (which === "all") (await cookies()).delete(SESSION_COOKIE);
}

/* ------------------------------------------------- Between the two steps */

/** After a correct password when two-step sign-in is on: a short-lived token that only the code page accepts. */
export async function startPending() {
  const expires = new Date(Date.now() + PENDING_MINUTES * 60_000);
  (await cookies()).set(PENDING_COOKIE, await signToken("two-step", { step: "password" }, expires), cookieOptions(expires));
}

export async function hasPending(): Promise<boolean> {
  return (await readToken("two-step", (await cookies()).get(PENDING_COOKIE)?.value)) !== null;
}

export async function clearPending() {
  (await cookies()).delete(PENDING_COOKIE);
}
