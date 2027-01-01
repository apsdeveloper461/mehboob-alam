import "server-only";
import { addActivities, getLead, listActivities, updateLead } from "@/lib/crm/db";
import { workStatusLabel, type WorkStatus } from "@/lib/crm/money";
import { setShareStatus } from "@/lib/crm/people";
import { personMoney, type PersonMoney, type PersonShare } from "@/lib/crm/sales";
import { OPEN_STAGES, todayHere, type Activity, type ActivityKind, type Lead } from "@/lib/crm/schema";
import { supabase } from "@/lib/supabase";
import type { PortalPerson } from "./auth";
import { addProjectLink } from "./data";

/**
 * The salesperson's and the developer's dashboards (plan phase 6). A
 * salesperson reaches only the leads given to them; a developer only their own
 * jobs. Every change checks that first, then notes on the lead who did it.
 */

const db = supabase;

function must<T>(result: { data: T | null; error: { message: string } | null }): T {
  if (result.error) throw new Error(result.error.message);
  return result.data as T;
}

/* ------------------------------------------------------------ Salespeople */

export type SalesLead = Pick<Lead, "id" | "name" | "business" | "stage" | "next_step" | "next_step_on" | "call_at" | "created_at">;
export type SalesDashboard = { leads: SalesLead[]; due: SalesLead[]; calls: SalesLead[]; closed: PersonShare[]; money: PersonMoney };

export async function salesDashboard(person: PortalPerson): Promise<SalesDashboard> {
  const [rows, money] = await Promise.all([
    db().from("crm_leads").select("id,name,business,stage,next_step,next_step_on,call_at,created_at").eq("assigned_to", person.id).order("created_at", { ascending: false }).limit(500),
    personMoney(person.id),
  ]);
  const leads = must(rows) as SalesLead[];
  const today = todayHere();
  const open = leads.filter((l) => OPEN_STAGES.includes(l.stage));
  const now = Date.now();
  return {
    leads,
    due: open.filter((l) => l.next_step_on && l.next_step_on <= today).sort((a, b) => (a.next_step_on ?? "").localeCompare(b.next_step_on ?? "")),
    calls: open.filter((l) => l.call_at && new Date(l.call_at).getTime() > now - 3_600_000).sort((a, b) => (a.call_at ?? "").localeCompare(b.call_at ?? "")),
    closed: money.shares.filter((s) => s.part === "closed"),
    money,
  };
}

/** What a salesperson's timeline shows: the work on the lead, not the agents' or tracking notes. */
const SHOWN = new Set<ActivityKind>(["note", "message", "call", "email", "stage", "booking", "form", "email_out", "email_in", "proposal", "payment"]);

async function ownLead(person: PortalPerson, leadId: number): Promise<Lead> {
  const lead = await getLead(leadId);
  if (!lead || lead.assigned_to !== person.id) throw new Error("That lead isn't given to you.");
  return lead;
}

export async function salesLead(person: PortalPerson, leadId: number): Promise<{ lead: Lead; activities: Activity[] } | null> {
  const lead = await getLead(leadId);
  if (!lead || lead.assigned_to !== person.id) return null;
  return { lead, activities: (await listActivities(leadId)).filter((a) => SHOWN.has(a.kind)) };
}

export async function salesAddNote(person: PortalPerson, leadId: number, input: { kind: "note" | "call" | "message" | "email"; body: string }) {
  await ownLead(person, leadId);
  await addActivities([{ lead_id: leadId, kind: input.kind, body: `${input.body}\n\n(${person.name})` }]);
}

export async function salesSetStep(person: PortalPerson, leadId: number, input: { next_step: string; next_step_on: string }) {
  await ownLead(person, leadId);
  await updateLead(leadId, { next_step: input.next_step, next_step_on: input.next_step_on });
}

export async function salesMoveStage(person: PortalPerson, leadId: number, input: { stage: Lead["stage"]; lost_reason: string }) {
  const lead = await ownLead(person, leadId);
  if (lead.stage === input.stage) return;
  await updateLead(leadId, { stage: input.stage, ...(input.stage === "lost" ? { lost_reason: input.lost_reason } : {}) });
  await addActivities([{ lead_id: leadId, kind: "note", body: `${person.name} moved this lead${input.stage === "lost" && input.lost_reason ? `. Why: ${input.lost_reason}` : "."}` }]);
}

/* ------------------------------------------------------------- Developers */

export type WorkDashboard = { jobs: PersonShare[]; money: PersonMoney };

export async function workDashboard(person: PortalPerson): Promise<WorkDashboard> {
  const money = await personMoney(person.id);
  const order: Record<string, number> = { in_progress: 0, todo: 1, delivered: 2 };
  const jobs = money.shares
    .filter((s) => s.part === "work")
    .sort((a, b) => order[a.status] - order[b.status] || (a.due_on ?? "9999").localeCompare(b.due_on ?? "9999") || b.closed_on.localeCompare(a.closed_on));
  return { jobs, money };
}

/** Moves one of the developer's own jobs on. Delivering can add a link the client sees. */
export async function setJobStatus(person: PortalPerson, shareId: number, status: WorkStatus, link?: { label: string; url: string }) {
  const row = must(await db().from("crm_sale_shares").select("id,person_id,part,work,sale:crm_sales(lead_id,title)").eq("id", shareId).maybeSingle()) as {
    id: number;
    person_id: number;
    part: string;
    work: string;
    sale: { lead_id: number; title: string } | null;
  } | null;
  if (!row || row.person_id !== person.id || row.part !== "work" || !row.sale) throw new Error("That job isn't yours.");
  await setShareStatus(shareId, status);
  if (status === "delivered" && link?.url) await addProjectLink(row.sale.lead_id, { label: link.label, url: link.url }, person.id);
  await addActivities([
    {
      lead_id: row.sale.lead_id,
      kind: "note",
      body: `${person.name} marked "${row.work || row.sale.title}" as ${workStatusLabel(status).toLowerCase()}${link?.url ? `, with a link: ${link.url}` : ""}.`,
    },
  ]);
}
