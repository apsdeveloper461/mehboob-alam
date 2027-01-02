import "server-only";
import { getOffer } from "@/lib/content";
import { dealPackages } from "@/lib/offer";
import { supabase, supabaseConnected } from "@/lib/supabase";
import {
  OPEN_STAGES,
  UNFINISHED_STEP,
  ZONE_OFFSET,
  stageLabel,
  todayHere,
  type Activity,
  type ActivityKind,
  type Channel,
  type Lead,
  type LeadInput,
  type Source,
  type Stage,
} from "./schema";

/** The CRM shares the site's Supabase project; see lib/supabase.ts. */
export const crmConnected = supabaseConnected;
const db = supabase;

/** Supabase answers with { data, error }; this turns an error into a thrown one. */
function must<T>(result: { data: T | null; error: { message: string } | null }): T {
  if (result.error) throw new Error(result.error.message);
  return result.data as T;
}

const LEAD_COLUMNS =
  "id,name,business,kind,email,phone,country,link,source,stream,brought_by,assigned_to,stage,package,value_usd,lost_reason,next_step,next_step_on,call_at,cal_booking_uid,token,time_zone,sole_trader,opener,research,problems,fit_score,researched_at,call_brief,call_brief_for,delivered_on,last_visit_at,site_score,portal_access,created_at,updated_at,stage_changed_at";

/* ------------------------------------------------------------------ Leads */

export type LeadFilters = { q?: string; stage?: string; source?: string; stream?: string; due?: boolean };

export async function listLeads(filters: LeadFilters = {}, limit = 500): Promise<Lead[]> {
  let query = db().from("crm_leads").select(LEAD_COLUMNS).order("updated_at", { ascending: false }).limit(limit);
  // Characters that mean something in Supabase's filter syntax are dropped from the search.
  const q = (filters.q ?? "").replace(/[,()%*\\"']/g, " ").trim().slice(0, 80);
  if (q) query = query.or(`name.ilike.%${q}%,business.ilike.%${q}%,email.ilike.%${q}%,kind.ilike.%${q}%`);
  if (filters.stage) query = query.eq("stage", filters.stage);
  if (filters.source) query = query.eq("source", filters.source);
  if (filters.stream) query = query.eq("stream", filters.stream);
  if (filters.due) query = query.lte("next_step_on", todayHere()).in("stage", OPEN_STAGES);
  return must(await query) as Lead[];
}

/** The first moment of a day on your clock, as a timestamp the database understands. */
export const startOfDay = (day: string) => `${day}T00:00:00${ZONE_OFFSET}`;

/** Leads added between two days on your clock, both included, oldest first. */
export async function leadsAdded(span: { from: string; to: string }): Promise<Lead[]> {
  const next = new Date(Date.parse(`${span.to}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
  return must(await db().from("crm_leads").select(LEAD_COLUMNS).gte("created_at", startOfDay(span.from)).lt("created_at", startOfDay(next)).order("created_at").limit(5000)) as Lead[];
}

/** Every stage each lead was moved to, oldest first, with when. */
export async function stageMoves(leadIds: number[]): Promise<Map<number, { stage: string; at: string }[]>> {
  const moves = new Map<number, { stage: string; at: string }[]>();
  for (let i = 0; i < leadIds.length; i += 200) {
    const rows = must(
      await db().from("crm_activities").select("lead_id,stage,created_at").in("lead_id", leadIds.slice(i, i + 200)).not("stage", "is", null).order("created_at").limit(10000),
    ) as { lead_id: number; stage: string; created_at: string }[];
    for (const r of rows) moves.set(r.lead_id, [...(moves.get(r.lead_id) ?? []), { stage: r.stage, at: r.created_at }]);
  }
  return moves;
}

/** Several leads at once, newest first. */
export async function leadsByIds(ids: number[]): Promise<Lead[]> {
  if (!ids.length) return [];
  return must(await db().from("crm_leads").select(LEAD_COLUMNS).in("id", ids).order("updated_at", { ascending: false }).limit(2000)) as Lead[];
}

export async function getLead(id: number): Promise<Lead | null> {
  return must(await db().from("crm_leads").select(LEAD_COLUMNS).eq("id", id).maybeSingle()) as Lead | null;
}

export async function listActivities(leadId: number): Promise<Activity[]> {
  return must(await db().from("crm_activities").select("*").eq("lead_id", leadId).order("created_at", { ascending: false }).order("id", { ascending: false }).limit(300)) as Activity[];
}

/** A package picked without a value takes the package's price. */
async function withValue<T extends Partial<LeadInput>>(input: T): Promise<T> {
  if (input.package && !input.value_usd) {
    const price = dealPackages(await getOffer()).find(([name]) => name === input.package)?.[1];
    if (price) return { ...input, value_usd: price };
  }
  return input;
}

const cleanDate = <T extends { next_step_on?: string | null }>(row: T) => ({ ...row, next_step_on: row.next_step_on || null });

/** Who brought a lead and who works it, set from the lead form. */
type LeadPeople = { brought_by?: number | null; assigned_to?: number | null };

type NewLead = Partial<LeadInput> & LeadPeople & { name: string; call_at?: string | null; cal_booking_uid?: string | null };

export async function createLead(input: NewLead, firstNote?: { kind: ActivityKind; body: string }): Promise<number> {
  const row = cleanDate(await withValue(input));
  const { id } = must(await db().from("crm_leads").insert(row).select("id").single()) as { id: number };
  const stage = (row.stage ?? "new") as Stage;
  await addActivities([
    { lead_id: id, kind: "stage", stage, body: `Added as ${stageLabel(stage)}` },
    ...(firstNote?.body ? [{ lead_id: id, kind: firstNote.kind, body: firstNote.body }] : []),
  ]);
  return id;
}

/** Saves a lead and, if its stage changed, notes the move so the monthly numbers count it. */
export async function updateLead(id: number, changes: Partial<LeadInput> & LeadPeople & { call_at?: string | null; cal_booking_uid?: string | null }) {
  const before = await getLead(id);
  if (!before) throw new Error("That lead no longer exists.");
  const row = "next_step_on" in changes ? cleanDate(changes) : changes;
  must(await db().from("crm_leads").update(await withValue(row)).eq("id", id).select("id"));
  if (changes.stage && changes.stage !== before.stage) {
    await addActivities([{ lead_id: id, kind: "stage", stage: changes.stage, body: `Moved from ${stageLabel(before.stage)} to ${stageLabel(changes.stage)}` }]);
    if (changes.stage === "won" || changes.stage === "lost") {
      await stopSequences(id, changes.stage === "won" ? "Won" : "Lost");
      // The "when X, do Y" rules for won and lost leads run with the next automation pass.
      await addJob(id, `stage_${changes.stage}`, new Date());
    }
  }
}

/** Stops the lead's running sequence, if any. */
export async function stopSequences(leadId: number, reason: string) {
  must(await db().from("crm_enrollments").update({ status: "stopped", stop_reason: reason.slice(0, 200), updated_at: new Date().toISOString() }).eq("lead_id", leadId).eq("status", "active").select("id"));
}

export async function addJob(leadId: number | null, kind: string, runAt: Date, payload: Record<string, unknown> = {}) {
  must(await db().from("crm_jobs").insert({ lead_id: leadId, kind, run_at: runAt.toISOString(), payload }).select("id"));
}

export async function deleteLead(id: number) {
  must(await db().from("crm_leads").delete().eq("id", id).select("id"));
}

export async function addActivities(rows: { lead_id: number; kind: ActivityKind; body: string; stage?: string | null }[]) {
  if (rows.length) must(await db().from("crm_activities").insert(rows).select("id"));
}

export async function deleteActivity(id: number) {
  must(await db().from("crm_activities").delete().eq("id", id).neq("kind", "stage").select("id"));
}

export async function findLeadByEmail(email: string): Promise<Lead | null> {
  if (!email) return null;
  const rows = must(await db().from("crm_leads").select(LEAD_COLUMNS).ilike("email", email.replace(/[%_\\]/g, "\\$&")).order("updated_at", { ascending: false }).limit(1)) as Lead[];
  return rows[0] ?? null;
}

export async function findLeadByBooking(uid: string): Promise<Lead | null> {
  if (!uid) return null;
  return must(await db().from("crm_leads").select(LEAD_COLUMNS).eq("cal_booking_uid", uid).maybeSingle()) as Lead | null;
}

/* --------------------------------------------------------------- Outreach */

export async function countOutreach(channel: Channel, by: 1 | -1): Promise<number> {
  return must(await db().rpc("crm_count_outreach", { p_day: todayHere(), p_channel: channel, p_by: by })) as number;
}

/* ------------------------------------------------------------------ Today */

export type MonthNumbers = { messages: number; leads: number; calls: number; clients: number; wonUsd: number };

/** The first moment of this month on your clock, as a timestamp the database understands. */
function monthStart() {
  const [y, m] = todayHere().split("-");
  return { day: `${y}-${m}-01`, at: `${y}-${m}-01T00:00:00${ZONE_OFFSET}` };
}

export async function monthNumbers(): Promise<MonthNumbers> {
  const start = monthStart();
  const [outreach, leads, moves] = await Promise.all([
    db().from("crm_outreach").select("sent").gte("day", start.day),
    db().from("crm_leads").select("id", { count: "exact", head: true }).gte("created_at", start.at),
    db().from("crm_activities").select("lead_id,stage").in("stage", ["call_booked", "won"]).gte("created_at", start.at),
  ]);
  const sent = must(outreach) as { sent: number }[];
  if (leads.error) throw new Error(leads.error.message);
  const stageMoves = must(moves) as { lead_id: number; stage: string }[];
  const called = new Set(stageMoves.filter((m) => m.stage === "call_booked").map((m) => m.lead_id));
  const won = [...new Set(stageMoves.filter((m) => m.stage === "won").map((m) => m.lead_id))];
  let wonUsd = 0;
  if (won.length) {
    const rows = must(await db().from("crm_leads").select("value_usd").in("id", won).eq("stage", "won")) as { value_usd: number }[];
    wonUsd = rows.reduce((sum, r) => sum + r.value_usd, 0);
  }
  return {
    messages: sent.reduce((sum, r) => sum + r.sent, 0),
    leads: leads.count ?? 0,
    calls: called.size,
    clients: won.length,
    wonUsd,
  };
}

export async function outreachToday(): Promise<Partial<Record<Channel, number>>> {
  const rows = must(await db().from("crm_outreach").select("channel,sent").eq("day", todayHere())) as { channel: Channel; sent: number }[];
  return Object.fromEntries(rows.map((r) => [r.channel, r.sent]));
}

/** Open leads with a next step due today or earlier, oldest first. */
export async function dueLeads(): Promise<Lead[]> {
  return must(
    await db().from("crm_leads").select(LEAD_COLUMNS).in("stage", OPEN_STAGES).lte("next_step_on", todayHere()).order("next_step_on").limit(100),
  ) as Lead[];
}

/** Open leads that have no next step at all, so nobody is forgotten. */
export async function leadsWithoutStep(): Promise<Lead[]> {
  return must(await db().from("crm_leads").select(LEAD_COLUMNS).in("stage", OPEN_STAGES).is("next_step_on", null).order("updated_at").limit(50)) as Lead[];
}

export async function upcomingCalls(): Promise<Lead[]> {
  const now = new Date();
  const week = new Date(now.getTime() + 8 * 86_400_000);
  return must(
    await db().from("crm_leads").select(LEAD_COLUMNS).gte("call_at", now.toISOString()).lte("call_at", week.toISOString()).order("call_at").limit(20),
  ) as Lead[];
}

/* ----------------------------------------------------- Automatic entries */

/** A contact form message becomes a lead, or a note on the lead with that email. */
export async function leadFromForm(message: { name: string; email: string; phone?: string; service: string; message: string }) {
  const body = `${message.service ? `About: ${message.service}\n\n` : ""}${message.phone ? `Phone: ${message.phone}\n\n` : ""}${message.message}`;
  const existing = await findLeadByEmail(message.email);
  const today = todayHere();
  if (existing) {
    await addActivities([{ lead_id: existing.id, kind: "form", body }]);
    // Someone who left a form earlier (stage New) and now wrote for real has replied.
    await updateLead(existing.id, { next_step: "Reply to their message", next_step_on: today, ...(!existing.phone && message.phone ? { phone: message.phone } : {}), ...(existing.stage === "lost" || existing.stage === "new" ? { stage: "replied" as Stage } : {}) });
    return existing.id;
  }
  const pack = dealPackages(await getOffer()).find(([name]) => name === message.service)?.[0] ?? "";
  return createLead(
    { name: message.name, email: message.email, phone: message.phone ?? "", source: "website" satisfies Source, stage: "replied", package: pack, next_step: "Reply to their message", next_step_on: today },
    { kind: "form", body },
  );
}

/**
 * Someone typed an email or phone into a website form and left without sending. They become a New
 * lead with a follow-up for today, unless they are already a lead (then nothing changes). Returns
 * the new lead id, or null when nothing was added.
 */
export async function leadFromUnfinished(u: { form: string; name: string; email: string; phone: string; service: string; message: string; url: string; business: string }) {
  const known = (await findLeadByEmail(u.email)) ?? (u.phone ? ((must(await db().from("crm_leads").select("id").eq("phone", u.phone).limit(1)) as { id: number }[])[0] ?? null) : null);
  if (known) return null;
  const typed = [u.business && `Business: ${u.business}`, u.url && `Website: ${u.url}`, u.service && `About: ${u.service}`, u.message].filter(Boolean).join("\n\n");
  const pack = u.service ? (dealPackages(await getOffer()).find(([name]) => name === u.service)?.[0] ?? "") : "";
  return createLead(
    { name: (u.name || u.email || u.phone).slice(0, 200), email: u.email, phone: u.phone, business: u.business, source: "website" satisfies Source, stage: "new", package: pack, next_step: UNFINISHED_STEP, next_step_on: todayHere() },
    { kind: "form", body: `Started the ${u.form} and left without sending it.${typed ? `\n\nWhat they had typed:\n${typed}` : ""}` },
  );
}

export type Booking = {
  event: "BOOKING_CREATED" | "BOOKING_RESCHEDULED" | "BOOKING_CANCELLED";
  uid: string;
  previousUid: string;
  name: string;
  email: string;
  startTime: string;
  notes: string;
};

/** A Cal.com booking adds or updates the lead, by booking first and email second. */
export async function leadFromBooking(b: Booking) {
  const lead = (await findLeadByBooking(b.uid)) ?? (await findLeadByBooking(b.previousUid)) ?? (await findLeadByEmail(b.email));
  const callDay = b.startTime ? todayHere(new Date(b.startTime)) : todayHere();
  const when = b.startTime ? new Date(b.startTime).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Karachi" }) : "";
  const early: Stage[] = ["new", "contacted", "replied", "lost"];

  if (b.event === "BOOKING_CANCELLED") {
    if (!lead) return null;
    await updateLead(lead.id, { call_at: null, next_step: "Call was cancelled. Follow up.", next_step_on: todayHere() });
    await addActivities([{ lead_id: lead.id, kind: "booking", body: `Cancelled the call${when ? ` set for ${when}` : ""}.${b.notes ? `\n\n${b.notes}` : ""}` }]);
    return lead.id;
  }

  const verb = b.event === "BOOKING_RESCHEDULED" ? "Moved the call to" : "Booked a call for";
  const body = `${verb} ${when} (Pakistan time).${b.notes ? `\n\n${b.notes}` : ""}`;
  if (!lead) {
    return createLead(
      { name: b.name || b.email, email: b.email, source: "calcom", stage: "call_booked", call_at: b.startTime || null, cal_booking_uid: b.uid, next_step: "Free call", next_step_on: callDay },
      { kind: "booking", body },
    );
  }
  await stopSequences(lead.id, "Booked a call");
  await updateLead(lead.id, {
    call_at: b.startTime || null,
    cal_booking_uid: b.uid,
    next_step: "Free call",
    next_step_on: callDay,
    ...(early.includes(lead.stage) ? { stage: "call_booked" as Stage } : {}),
  });
  await addActivities([{ lead_id: lead.id, kind: "booking", body }]);
  return lead.id;
}

/** One small read a day keeps the free Supabase project from being paused. */
export async function ping() {
  must(await db().from("crm_outreach").select("day").limit(1));
}

/* ----------------------------------------------------------------- Charts */

export type MonthPoint = { month: string; messages: number; leads: number; calls: number; clients: number };

/** The last few months on your clock, oldest first, as yyyy-mm. */
function lastMonths(count: number) {
  const [y, m] = todayHere().split("-").map(Number);
  return Array.from({ length: count }, (_, i) => {
    const d = new Date(Date.UTC(y, m - 1 - (count - 1 - i), 1));
    return d.toISOString().slice(0, 7);
  });
}

const monthOf = (iso: string) => todayHere(new Date(iso)).slice(0, 7);

/** Messages, new leads, calls booked and clients won per month, for the trend charts. */
export async function monthlyTrend(count = 6): Promise<MonthPoint[]> {
  const months = lastMonths(count);
  const startDay = `${months[0]}-01`;
  const startAt = `${startDay}T00:00:00${ZONE_OFFSET}`;
  const [outreach, leads, moves] = await Promise.all([
    db().from("crm_outreach").select("day,sent").gte("day", startDay).limit(5000),
    db().from("crm_leads").select("created_at").gte("created_at", startAt).limit(5000),
    db().from("crm_activities").select("lead_id,stage,created_at").in("stage", ["call_booked", "won"]).gte("created_at", startAt).limit(5000),
  ]);
  const points = new Map(months.map((month) => [month, { month, messages: 0, leads: 0, calls: 0, clients: 0 }]));
  for (const r of must(outreach) as { day: string; sent: number }[]) {
    const p = points.get(r.day.slice(0, 7));
    if (p) p.messages += r.sent;
  }
  for (const r of must(leads) as { created_at: string }[]) {
    const p = points.get(monthOf(r.created_at));
    if (p) p.leads += 1;
  }
  // A lead counts once a month per stage, even if it went back and forth.
  const seen = new Set<string>();
  for (const r of must(moves) as { lead_id: number; stage: string; created_at: string }[]) {
    const month = monthOf(r.created_at);
    const key = `${month}:${r.stage}:${r.lead_id}`;
    const p = points.get(month);
    if (!p || seen.has(key)) continue;
    seen.add(key);
    if (r.stage === "call_booked") p.calls += 1;
    else p.clients += 1;
  }
  return [...points.values()];
}

/** Messages sent each day for the last few weeks, oldest first, with empty days as 0. */
export async function dailyOutreach(days = 30): Promise<{ day: string; sent: number }[]> {
  const today = todayHere();
  const list = Array.from({ length: days }, (_, i) => new Date(Date.parse(`${today}T00:00:00Z`) - (days - 1 - i) * 86_400_000).toISOString().slice(0, 10));
  const rows = must(await db().from("crm_outreach").select("day,sent").gte("day", list[0])) as { day: string; sent: number }[];
  const sums = new Map<string, number>();
  for (const r of rows) sums.set(r.day, (sums.get(r.day) ?? 0) + r.sent);
  return list.map((day) => ({ day, sent: sums.get(day) ?? 0 }));
}
