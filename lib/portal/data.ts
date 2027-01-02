import "server-only";
import { leadPayments, listProposals, type Payment } from "@/lib/crm/after-sale";
import { listContracts } from "@/lib/crm/contracts";
import type { Journey } from "@/lib/crm/journey";
import { journeyOf } from "@/lib/crm/journey-steps";
import { addActivities, createLead, getLead } from "@/lib/crm/db";
import { siteKey } from "@/lib/crm/finder-parse";
import type { Breakdown } from "@/lib/crm/money";
import { leadSales, listSales, personMoney, type PersonMoney } from "@/lib/crm/sales";
import { todayHere } from "@/lib/crm/schema";
import type { PartnerLeadInput, ProjectLinkInput } from "@/lib/schemas/portal";
import { supabase } from "@/lib/supabase";
import type { PortalClient, PortalPerson } from "./auth";
import { knownLead, partnerBreakdown, projectStatus, type WorkState } from "./view";

/**
 * What each portal dashboard shows. Every function takes the signed-in person
 * or client and reads only their rows, so a page can never show someone else's.
 */

const db = supabase;

function must<T>(result: { data: T | null; error: { message: string } | null }): T {
  if (result.error) throw new Error(result.error.message);
  return result.data as T;
}

/* --------------------------------------------------------------- Partners */

export type PartnerLead = { id: number; name: string; business: string; stage: string; created_at: string };

/** A sale a partner brought, with the money as they may see it. */
export type PartnerSale = { id: number; title: string; lead_name: string; closed_on: string; price_cents: number; paid_cents: number; breakdown: Breakdown; mine: number; owed: number };

export type PartnerDashboard = { leads: PartnerLead[]; sales: PartnerSale[]; money: PersonMoney };

export async function partnerDashboard(partner: PortalPerson): Promise<PartnerDashboard> {
  const [leads, money, sales] = await Promise.all([
    db().from("crm_leads").select("id,name,business,stage,created_at").eq("brought_by", partner.id).order("created_at", { ascending: false }).limit(500),
    personMoney(partner.id),
    listSales(),
  ]);
  const mine = new Set([partner.id]);
  const saleIds = new Set(money.shares.map((s) => s.sale_id));
  return {
    leads: must(leads) as PartnerLead[],
    money,
    sales: sales
      .filter((s) => saleIds.has(s.id))
      .map((s) => {
        const own = s.shares.filter((x) => x.person_id === partner.id);
        return {
          id: s.id,
          title: s.title,
          lead_name: [s.lead_name, s.lead_business].filter(Boolean).join(", "),
          closed_on: s.closed_on,
          price_cents: s.price_cents,
          paid_cents: s.paid_cents,
          breakdown: partnerBreakdown(
            s.money,
            s.shares.map((x) => ({ id: x.id, person_id: x.person_id, role: x.person?.role ?? "", job_title: x.person?.job_title ?? "" })),
            mine,
          ),
          mine: own.reduce((sum, x) => sum + x.amount, 0),
          owed: own.reduce((sum, x) => sum + x.owed, 0),
        };
      }),
  };
}

/**
 * Adds a lead a partner sent, unless the CRM knows them already (by email,
 * phone or website): the first to bring a lead owns it. A repeat gets a note on
 * the lead you have, and the partner is told only that it's known.
 */
export async function partnerAddLead(partner: Pick<PortalPerson, "id" | "name">, input: PartnerLeadInput, via: "portal" | "their CRM"): Promise<"added" | "known"> {
  const existing = must(await db().from("crm_leads").select("id,email,phone,link").limit(20000)) as { id: number; email: string; phone: string; link: string }[];
  const known = knownLead(input, existing, siteKey);
  const sent = `${partner.name} sent ${input.name}${input.business ? ` (${input.business})` : ""} through ${via === "portal" ? "the portal" : "their CRM"}`;
  if (known) {
    await addActivities([{ lead_id: known.id, kind: "note", body: `${sent}, but this lead was already here, so it wasn't added again.${input.note ? `\n\nTheir note: ${input.note}` : ""}` }]);
    return "known";
  }
  await createLead(
    {
      name: input.name,
      business: input.business,
      email: input.email,
      phone: input.phone,
      link: input.link,
      country: input.country,
      source: "referral",
      stage: "new",
      brought_by: partner.id,
      next_step: `New lead from ${partner.name}. Get in touch.`,
      next_step_on: todayHere(),
    },
    { kind: "note", body: `${sent}.${input.note ? `\n\nTheir note: ${input.note}` : ""}` },
  );
  return "added";
}

/* ---------------------------------------------------------------- Clients */

export type ProjectLink = { id: number; lead_id: number; label: string; url: string; added_by: number | null; created_at: string };

export const listProjectLinks = async (leadId: number) =>
  must(await db().from("crm_project_links").select("id,lead_id,label,url,added_by,created_at").eq("lead_id", leadId).order("created_at")) as ProjectLink[];

export async function addProjectLink(leadId: number, input: ProjectLinkInput, addedBy: number | null = null) {
  must(
    await db()
      .from("crm_project_links")
      .insert({ lead_id: leadId, ...input, added_by: addedBy })
      .select("id"),
  );
}

export async function deleteProjectLink(id: number) {
  must(await db().from("crm_project_links").delete().eq("id", id).select("id"));
}

export type ClientProject = {
  id: number;
  name: string;
  business: string;
  status: ReturnType<typeof projectStatus>;
  deliveredOn: string | null;
  sales: { id: number; title: string; package: string; closed_on: string; price_cents: number }[];
  /** Each part of the price. `token` opens its invoice (or receipt, once paid) once it's invoiced. */
  payments: (Pick<Payment, "id" | "label" | "amount_usd" | "status" | "due_on" | "paid_on" | "invoice_no" | "client_says_paid_at"> & { token: string | null })[];
  proposals: { title: string; token: string; accepted_at: string | null }[];
  /** Contracts sent to them: to sign, or signed. */
  contracts: { title: string; token: string; status: "sent" | "signed"; signed_at: string | null }[];
  links: ProjectLink[];
  /** Where the project is, in the client's words. Your own next steps stay in the admin. */
  journey: { steps: Journey["steps"]; next: Journey["client"] };
};

export async function clientProject(client: PortalClient): Promise<ClientProject | null> {
  const [lead, sales, payments, proposals, links, contracts] = await Promise.all([
    getLead(client.id),
    leadSales(client.id),
    leadPayments(client.id),
    listProposals(client.id),
    listProjectLinks(client.id),
    listContracts(client.id),
  ]);
  if (!lead) return null;
  const work = sales.flatMap((s) => s.shares.filter((x) => x.part === "work").map((x) => x.status as WorkState));
  const journey = journeyOf(lead, { proposals, contracts, payments, sales });
  return {
    id: lead.id,
    name: lead.name,
    business: lead.business,
    status: projectStatus(lead.delivered_on, work),
    deliveredOn: lead.delivered_on,
    sales: sales.map(({ id, title, package: pkg, closed_on, price_cents }) => ({ id, title, package: pkg, closed_on, price_cents })),
    payments: payments
      .filter((p) => p.status !== "cancelled")
      .map((p) => ({
        id: p.id,
        label: p.label,
        amount_usd: p.amount_usd,
        status: p.status,
        due_on: p.due_on,
        paid_on: p.paid_on,
        invoice_no: p.invoice_no,
        client_says_paid_at: p.client_says_paid_at,
        token: p.status !== "planned" && p.invoice_no ? p.token : null,
      })),
    proposals: proposals.filter((p) => p.status === "accepted").map((p) => ({ title: p.title, token: p.token, accepted_at: p.accepted_at })),
    contracts: contracts.flatMap((c) => (c.status === "sent" || c.status === "signed" ? [{ title: c.title, token: c.token, status: c.status, signed_at: c.signed_at }] : [])),
    links,
    journey: { steps: journey.steps, next: journey.client },
  };
}

/* -------------------------------------------------------------- The admin */

/** Switches portal sign-in on or off for a person or a client. */
export async function setPortalAccess(kind: "person" | "lead", id: number, on: boolean) {
  const table = kind === "person" ? "crm_people" : "crm_leads";
  must(await db().from(table).update({ portal_access: on }).eq("id", id).select("id"));
}
