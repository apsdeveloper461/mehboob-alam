import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { describeDevice } from "@/lib/auth";
import { getLook } from "@/lib/crm/email";
import { mailReady, sendMail } from "@/lib/crm/mail";
import { portalSignIn } from "@/lib/emails";
import { absolute } from "@/lib/site";
import { supabase, supabaseConnected } from "@/lib/supabase";

/**
 * Sign-in for /portal (plan phase 5): partners, salespeople, developers and
 * clients get a one-time link by email. No passwords. The admin sign-in is
 * separate and unchanged.
 *
 * - A link works once. Emailed links last 15 minutes; a link you copy from the
 *   admin to send yourself lasts 24 hours.
 * - Only hashes of links and session tokens are stored.
 * - Who may sign in is worked out again on every request from the CRM: switch a
 *   person's or client's portal access off and they are out at once.
 */

const db = supabase;
const secure = process.env.NODE_ENV === "production";

/** `__Host-` ties the cookie to this exact host over https. Lax, so a link from an email opens the dashboard signed in. */
export const PORTAL_COOKIE = secure ? "__Host-portal" : "portal_dev";
const SESSION_DAYS = 30;
const TOUCH_MINUTES = 10;
export const LINK_MINUTES = 15;
export const COPIED_LINK_HOURS = 24;
/** Links one address can be sent in an hour, whoever asks. */
const LINKS_AN_HOUR = 3;

function must<T>(result: { data: T | null; error: { message: string } | null }): T {
  if (result.error) throw new Error(result.error.message);
  return result.data as T;
}

const hash = (token: string) => createHash("sha256").update(`portal:${token}`).digest("hex");
const newToken = () => randomBytes(32).toString("base64url");
const TOKEN = /^[A-Za-z0-9_-]{43}$/;
export const cleanEmail = (email: string) => email.trim().toLowerCase();
const exactly = (value: string) => value.replace(/[%_\\]/g, "\\$&");

/* ----------------------------------------------------------------- Access */

export type PortalRole = "partner" | "salesperson" | "developer" | "client";
export const PORTAL_ROLES: PortalRole[] = ["partner", "salesperson", "developer", "client"];
export type PortalPerson = { id: number; name: string; role: Exclude<PortalRole, "client">; job_title: string };
export type PortalClient = { id: number; name: string; business: string };
export type PortalAccess = { email: string; name: string; people: PortalPerson[]; clients: PortalClient[]; roles: PortalRole[] };

/** Everything an email address may see: the people rows and client leads with portal access. */
export async function portalAccess(email: string): Promise<PortalAccess | null> {
  const address = cleanEmail(email);
  if (!/^[^@\s]+@[^@\s]+$/.test(address)) return null;
  const [people, clients] = await Promise.all([
    db().from("crm_people").select("id,name,role,job_title").ilike("email", exactly(address)).eq("active", true).eq("portal_access", true).neq("role", "platform").order("id"),
    db().from("crm_leads").select("id,name,business").ilike("email", exactly(address)).eq("portal_access", true).order("id"),
  ]);
  const p = must(people) as PortalPerson[];
  const c = must(clients) as PortalClient[];
  const roles = PORTAL_ROLES.filter((role) => (role === "client" ? c.length > 0 : p.some((x) => x.role === role)));
  if (!roles.length) return null;
  return { email: address, name: p[0]?.name ?? c[0]?.name ?? address, people: p, clients: c, roles };
}

/** The person row behind one role, if this account has it. */
export const personAs = (access: PortalAccess, role: Exclude<PortalRole, "client">) => access.people.find((p) => p.role === role) ?? null;

/* ------------------------------------------------------------------ Links */

async function makeLink(email: string, minutes: number): Promise<string> {
  const token = newToken();
  must(
    await db()
      .from("portal_links")
      .insert({ email, token_hash: hash(token), expires_at: new Date(Date.now() + minutes * 60_000).toISOString() })
      .select("id"),
  );
  return absolute(`/portal/sign-in/${token}`);
}

async function mailLink(access: PortalAccess, minutes: number) {
  const url = await makeLink(access.email, minutes);
  const mail = portalSignIn({ name: access.name, url, minutes }, await getLook());
  await sendMail({ to: access.email, subject: mail.subject, text: mail.text, html: mail.html, tags: { kind: "portal-link" } }, `portal-${hash(url).slice(0, 40)}`);
}

/** From the sign-in page. Sends a link only to an address with access, and says nothing either way. */
export async function requestLink(email: string): Promise<void> {
  const address = cleanEmail(email);
  const since = new Date(Date.now() - 3_600_000).toISOString();
  const { count } = await db().from("portal_links").select("id", { count: "exact", head: true }).eq("email", address).gte("created_at", since);
  if ((count ?? 0) >= LINKS_AN_HOUR || !mailReady()) return;
  const access = await portalAccess(address);
  if (access) await mailLink(access, LINK_MINUTES);
}

/** From the admin: emails a link now. */
export async function emailLinkTo(email: string) {
  if (!mailReady()) throw new Error("Email sending isn't set up yet. Copy a link and send it yourself.");
  const access = await portalAccess(email);
  if (!access) throw new Error("Switch their portal access on first (and check they have an email address).");
  await mailLink(access, LINK_MINUTES);
}

/** From the admin: a link you send yourself, on WhatsApp or anywhere. */
export async function copyLinkFor(email: string): Promise<string> {
  const access = await portalAccess(email);
  if (!access) throw new Error("Switch their portal access on first (and check they have an email address).");
  return makeLink(access.email, COPIED_LINK_HOURS * 60);
}

export type LinkState = { email: string } | "used" | "expired" | "unknown";

/** What a link is, without using it up, so mail scanners that open links can't sign anyone in. */
export async function peekLink(token: string): Promise<LinkState> {
  if (!TOKEN.test(token) || !supabaseConnected()) return "unknown";
  const row = must(await db().from("portal_links").select("email,expires_at,used_at").eq("token_hash", hash(token)).maybeSingle()) as {
    email: string;
    expires_at: string;
    used_at: string | null;
  } | null;
  if (!row) return "unknown";
  if (row.used_at) return "used";
  if (new Date(row.expires_at).getTime() <= Date.now()) return "expired";
  return { email: row.email };
}

/** Uses a link up and signs this browser in. False if it was used, ran out, or access was switched off. */
export async function redeemLink(token: string): Promise<boolean> {
  if (!TOKEN.test(token)) return false;
  const now = new Date().toISOString();
  const row = must(await db().from("portal_links").update({ used_at: now }).eq("token_hash", hash(token)).is("used_at", null).gt("expires_at", now).select("email").maybeSingle()) as {
    email: string;
  } | null;
  if (!row || !(await portalAccess(row.email))) return false;
  await startSession(row.email);
  return true;
}

/* --------------------------------------------------------------- Sessions */

async function startSession(email: string) {
  const token = newToken();
  const expires = new Date(Date.now() + SESSION_DAYS * 86_400_000);
  const device = describeDevice((await headers()).get("user-agent") ?? "");
  must(
    await db()
      .from("portal_sessions")
      .insert({ email, token_hash: hash(token), device, expires_at: expires.toISOString() })
      .select("id"),
  );
  (await cookies()).set(PORTAL_COOKIE, token, { httpOnly: true, secure, sameSite: "lax", path: "/", expires });
}

export type PortalUser = PortalAccess & { sessionId: string };

type SessionRow = { id: string; email: string; last_seen_at: string; expires_at: string; revoked_at: string | null };

/** The signed-in account for this request, checked against its session row and the CRM. */
export const portalUser = cache(async (): Promise<PortalUser | null> => {
  if (!supabaseConnected()) return null;
  const token = (await cookies()).get(PORTAL_COOKIE)?.value;
  if (!token || !TOKEN.test(token)) return null;
  const { data } = await db().from("portal_sessions").select("id,email,last_seen_at,expires_at,revoked_at").eq("token_hash", hash(token)).maybeSingle<SessionRow>();
  if (!data || data.revoked_at || new Date(data.expires_at).getTime() <= Date.now()) return null;
  if (Date.now() - new Date(data.last_seen_at).getTime() > TOUCH_MINUTES * 60_000) {
    await db().from("portal_sessions").update({ last_seen_at: new Date().toISOString() }).eq("id", data.id);
  }
  const access = await portalAccess(data.email);
  return access ? { ...access, sessionId: data.id } : null;
});

/** Call at the top of every portal page and action. With a role, sends anyone without it home. */
export async function requirePortal(role?: PortalRole): Promise<PortalUser> {
  const user = await portalUser();
  if (!user) redirect("/portal/login");
  if (role && !user.roles.includes(role)) redirect("/portal");
  return user;
}

export async function endPortalSession() {
  const jar = await cookies();
  const token = jar.get(PORTAL_COOKIE)?.value;
  if (token && TOKEN.test(token) && supabaseConnected()) {
    await db().from("portal_sessions").update({ revoked_at: new Date().toISOString() }).eq("token_hash", hash(token)).is("revoked_at", null);
  }
  jar.delete(PORTAL_COOKIE);
}

/* ------------------------------------------------------------ For the admin */

export type PortalStatus = { devices: number; lastSignIn: string | null };

export async function portalStatus(email: string): Promise<PortalStatus> {
  const address = cleanEmail(email);
  if (!address) return { devices: 0, lastSignIn: null };
  const rows = must(await db().from("portal_sessions").select("created_at,expires_at,revoked_at").eq("email", address).order("created_at", { ascending: false }).limit(50)) as {
    created_at: string;
    expires_at: string;
    revoked_at: string | null;
  }[];
  const now = Date.now();
  return { devices: rows.filter((r) => !r.revoked_at && new Date(r.expires_at).getTime() > now).length, lastSignIn: rows[0]?.created_at ?? null };
}

/** Signs an address out on every device. */
export async function signOutEverywhere(email: string) {
  must(await db().from("portal_sessions").update({ revoked_at: new Date().toISOString() }).eq("email", cleanEmail(email)).is("revoked_at", null).select("id"));
}
