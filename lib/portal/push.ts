import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { absolute } from "@/lib/site";
import { supabase } from "@/lib/supabase";
import type { PortalPerson } from "./auth";

/**
 * A partner's private lead address (plan phase 7): a URL their own CRM, Zapier
 * or Make posts new leads to. The key in it is shown once; only its hash is kept.
 */

const db = supabase;
const KEY = /^pk_[A-Za-z0-9_-]{32}$/;
const hash = (key: string) => createHash("sha256").update(`partner-lead:${key}`).digest("hex");
export const leadAddress = (key: string) => absolute(`/hooks/partner/${key}`);

function must<T>(result: { data: T | null; error: { message: string } | null }): T {
  if (result.error) throw new Error(result.error.message);
  return result.data as T;
}

/** When the partner's current address was made, or null if they have none. */
export async function leadKeyMadeAt(personId: number): Promise<string | null> {
  const row = must(await db().from("crm_people").select("lead_key_made_at").eq("id", personId).maybeSingle()) as { lead_key_made_at: string | null } | null;
  return row?.lead_key_made_at ?? null;
}

/** Makes a new address for a partner. Any address they had before stops working. */
export async function makeLeadKey(personId: number): Promise<string> {
  const person = must(await db().from("crm_people").select("role").eq("id", personId).maybeSingle()) as { role: string } | null;
  if (person?.role !== "partner") throw new Error("Only partners get a lead address.");
  const key = `pk_${randomBytes(24).toString("base64url")}`;
  must(
    await db()
      .from("crm_people")
      .update({ lead_key_hash: hash(key), lead_key_made_at: new Date().toISOString() })
      .eq("id", personId)
      .select("id"),
  );
  return leadAddress(key);
}

export async function dropLeadKey(personId: number) {
  must(await db().from("crm_people").update({ lead_key_hash: null, lead_key_made_at: null }).eq("id", personId).select("id"));
}

/** The active partner an address belongs to, or null. */
export async function partnerByKey(key: string): Promise<Pick<PortalPerson, "id" | "name"> | null> {
  if (!KEY.test(key)) return null;
  const row = must(await db().from("crm_people").select("id,name,role,active").eq("lead_key_hash", hash(key)).maybeSingle()) as { id: number; name: string; role: string; active: boolean } | null;
  return row && row.active && row.role === "partner" ? { id: row.id, name: row.name } : null;
}
