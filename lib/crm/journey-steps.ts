import "server-only";
import { z } from "zod";
import { getContent } from "@/lib/content";
import { writtenEmail } from "@/lib/email-look";
import { absolute } from "@/lib/site";
import { supabase } from "@/lib/supabase";
import { getPayment, invoicePayment, leadPayments, markDelivered, PAYMENT_COLUMNS, type Payment, type Proposal } from "./after-sale";
import { contractFromProposal, type Contract } from "./contracts";
import { addActivities, getLead, leadsByIds, updateLead } from "./db";
import { getFlag, getLook, onPass, setFlag } from "./email";
import { firstName } from "./email-schema";
import { emailInvoice, invoiceFill } from "./invoices";
import { attentionItems, attentionText, journeyFor, type AttentionItem, type AttentionRows, type Journey, type JourneyInput } from "./journey";
import { mailReady, sendMail } from "./mail";
import { formatDay, todayHere, ZONE, type Lead } from "./schema";

/**
 * The client journey on the server: the steps that run on their own (each can be switched off),
 * the journey of each client, the "Needs attention" list and its daily email. The rules
 * themselves are pure, in journey.ts.
 */

const db = supabase;
function must<T>(result: { data: T | null; error: { message: string } | null }): T {
  if (result.error) throw new Error(result.error.message);
  return result.data as T;
}

/* ------------------------------------------------------------ Settings */

export type JourneySettings = {
  /** Proposal accepted → the contract draft is made from it. */
  contractOnAccept: boolean;
  /** Contract signed → the first invoice is emailed. */
  invoiceOnSign: boolean;
  /** First payment in → each developer with a job on it is told to start. */
  startOnDeposit: boolean;
  /** Marked delivered → the rest is invoiced and emailed. Off: invoiced only, for you to send. */
  invoiceOnDelivery: boolean;
  /** Marking an invoice paid starts with "Email them the receipt" ticked. */
  receiptOnPaid: boolean;
  /** After delivery: testimonial, referral and check-in drafts in 3, 14 and 90 days. */
  asksAfterDelivery: boolean;
  /** A morning email listing what needs you, only when something does. */
  dailyAlert: boolean;
  /** Where it goes. Blank: the email on your profile. */
  alertTo: string;
};

export const DEFAULT_JOURNEY_SETTINGS: JourneySettings = {
  contractOnAccept: true,
  invoiceOnSign: true,
  startOnDeposit: true,
  invoiceOnDelivery: true,
  receiptOnPaid: true,
  asksAfterDelivery: true,
  dailyAlert: true,
  alertTo: "",
};

export const journeySettingsSchema = z.object({
  contractOnAccept: z.boolean(),
  invoiceOnSign: z.boolean(),
  startOnDeposit: z.boolean(),
  invoiceOnDelivery: z.boolean(),
  receiptOnPaid: z.boolean(),
  asksAfterDelivery: z.boolean(),
  dailyAlert: z.boolean(),
  alertTo: z.union([z.literal(""), z.email("That email doesn't look right.")]),
});

export async function getJourneySettings(): Promise<JourneySettings> {
  const parsed = journeySettingsSchema.safeParse({ ...DEFAULT_JOURNEY_SETTINGS, ...((await getFlag("journey")) as object | null) });
  return parsed.success ? parsed.data : DEFAULT_JOURNEY_SETTINGS;
}

export const saveJourneySettings = async (settings: JourneySettings) => setFlag("journey", journeySettingsSchema.parse(settings));

/* ------------------------------------------------------------ Steps that run on their own */

const note = (leadId: number, body: string) => addActivities([{ lead_id: leadId, kind: "auto", body }]);
const reason = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** Proposal accepted: the contract draft waits for you to check and send it. */
export async function afterAccept(proposal: Pick<Proposal, "id" | "lead_id">) {
  if (!(await getJourneySettings()).contractOnAccept) return;
  await contractFromProposal(proposal);
}

/**
 * Emails an invoice with its PDF, the way the Send button does. Never throws: when it can't
 * go out, the lead's history says why, so you can send it from the invoice's page.
 */
async function sendInvoiceNow(id: number, why: string): Promise<boolean> {
  const p = await getPayment(id);
  const lead = await getLead(p.lead_id);
  const name = p.invoice_no ?? p.label;
  if (!lead) return false;
  if (p.status !== "invoiced" || p.sent_at) return false;
  if (!mailReady()) {
    await note(lead.id, `${why}: invoice ${name} is ready. Email isn't set up yet, so send it from its page.`);
    return false;
  }
  if (!lead.email) {
    await note(lead.id, `${why}: invoice ${name} is ready. There's no email address on the lead, so share its link yourself.`);
    return false;
  }
  try {
    const { mail } = await invoiceFill(p, lead);
    await emailInvoice(p.id, mail);
    await note(lead.id, `${why}: invoice ${name} was emailed by itself.`);
    return true;
  } catch (error) {
    console.error("An invoice wasn't sent by itself", error);
    await note(lead.id, `${why}: invoice ${name} wasn't emailed (${reason(error)}). Send it from its page.`);
    return false;
  }
}

/** Contract signed: the first invoice goes out, unless money has come in already. */
export async function afterSign(c: Pick<Contract, "lead_id" | "proposal_id">) {
  if (!(await getJourneySettings()).invoiceOnSign) return;
  const all = (await leadPayments(c.lead_id)).filter((p) => p.status !== "cancelled");
  const mine = c.proposal_id ? all.filter((p) => p.proposal_id === c.proposal_id) : [];
  const payments = mine.length ? mine : all;
  if (!payments.length || payments.some((p) => p.status === "paid")) return;
  const first = payments[0];
  if (first.status === "invoiced" && first.sent_at) return;
  if (first.status === "planned") await invoicePayment(first.id);
  await sendInvoiceNow(first.id, "Contract signed");
}

/** An invoice was marked paid. The first money in starts the work; the last one closes the money side. */
export async function afterPaid(id: number) {
  const paid = await getPayment(id);
  const settings = await getJourneySettings();
  const payments = (await leadPayments(paid.lead_id)).filter((p) => p.status !== "cancelled");
  const done = payments.filter((p) => p.status === "paid");
  if (done.length === 1 && done[0].id === paid.id && settings.startOnDeposit) await startTheWork(paid.lead_id).catch((error) => console.error("The team wasn't told to start", error));
  if (payments.length && done.length === payments.length) {
    const lead = await getLead(paid.lead_id);
    if (!lead) return;
    await note(lead.id, "Paid in full.");
    await updateLead(
      lead.id,
      lead.delivered_on ? { next_step: "Closed: delivered and paid in full", next_step_on: "" } : { next_step: "Paid in full: deliver the project", next_step_on: todayHere() },
    );
  }
}

type Job = { id: number; person_id: number; work: string; due_on: string | null; sale_title: string };

/** The deposit is in: each developer with a job not started yet gets an email to start. */
async function startTheWork(leadId: number) {
  const sales = must(await db().from("crm_sales").select("id,title").eq("lead_id", leadId)) as { id: number; title: string }[];
  if (!sales.length) return;
  const titles = new Map(sales.map((s) => [s.id, s.title]));
  const shares = must(
    await db()
      .from("crm_sale_shares")
      .select("id,sale_id,person_id,work,due_on")
      .in(
        "sale_id",
        sales.map((s) => s.id),
      )
      .eq("part", "work")
      .eq("status", "todo"),
  ) as { id: number; sale_id: number; person_id: number; work: string; due_on: string | null }[];
  if (!shares.length) return;
  const people = must(
    await db()
      .from("crm_people")
      .select("id,name,email")
      .in("id", [...new Set(shares.map((s) => s.person_id))]),
  ) as { id: number; name: string; email: string }[];
  const jobs: Job[] = shares.map((s) => ({ id: s.id, person_id: s.person_id, work: s.work, due_on: s.due_on, sale_title: titles.get(s.sale_id) ?? "" }));

  const told: string[] = [];
  const notTold: string[] = [];
  const look = mailReady() ? await getLook() : null;
  for (const person of people) {
    const theirs = jobs.filter((j) => j.person_id === person.id);
    if (!look || !person.email) {
      notTold.push(person.name);
      continue;
    }
    const list = theirs.map((j) => `- ${j.work || j.sale_title}${j.work && j.sale_title ? ` (${j.sale_title})` : ""}${j.due_on ? `, due ${formatDay(j.due_on)}` : ""}`).join("\n");
    const subject = theirs.length === 1 ? `You can start: ${theirs[0].sale_title || theirs[0].work}` : `You can start ${theirs.length} jobs`;
    const body = `Hi ${firstName(person.name)},\n\nThe client's first payment is in, so the work can start:\n\n${list}\n\nMark each job as you go, in your portal.\n\n[Open your jobs](${absolute("/portal/work")})`;
    const email = writtenEmail(look, subject, body, "");
    try {
      await sendMail({ to: person.email, subject: email.subject, text: email.text, html: email.html, tags: { kind: "work-start" } }, `work-start-${theirs.map((j) => j.id).join("-")}`);
      told.push(person.name);
    } catch (error) {
      console.error("A start email wasn't sent", error);
      notTold.push(person.name);
    }
  }
  const parts = [told.length ? `told ${told.join(", ")} to start` : "", notTold.length ? `tell ${notTold.join(", ")} yourself${mailReady() ? "" : " (email isn't set up yet)"}` : ""].filter(Boolean);
  await note(leadId, `First payment in: ${parts.join("; ")}.`);
}

/** Marks the project delivered, invoices what's left and, if switched on, emails those invoices. */
export async function deliver(leadId: number, on: string) {
  const settings = await getJourneySettings();
  const invoiced = await markDelivered(leadId, on, settings.asksAfterDelivery);
  if (!settings.invoiceOnDelivery) return;
  for (const id of invoiced) await sendInvoiceNow(id, "Delivered");
}

/* ------------------------------------------------------------ Journeys */

type ProposalRow = JourneyInput["proposals"][number] & { lead_id: number };
type ContractRow = JourneyInput["contracts"][number] & { lead_id: number };
type SaleRow = { id: number; lead_id: number; title: string; price_cents: number };

/** The journey from what's already loaded for one lead. */
export function journeyOf(
  lead: Pick<Lead, "id" | "source" | "delivered_on">,
  parts: { proposals: JourneyInput["proposals"]; contracts: JourneyInput["contracts"]; payments: Payment[]; sales: { shares: { part: string; status: string }[] }[] },
  today = todayHere(),
): Journey {
  return journeyFor(
    {
      leadId: lead.id,
      source: lead.source,
      deliveredOn: lead.delivered_on,
      hasSale: parts.sales.length > 0,
      proposals: parts.proposals,
      contracts: parts.contracts,
      payments: parts.payments,
      work: parts.sales.flatMap((s) => s.shares.filter((x) => x.part === "work")),
    },
    today,
  );
}

/** Whether a lead has become a client: it's won, accepted a proposal, or has a sale. */
export const isClient = (lead: Pick<Lead, "stage">, parts: { proposals: { status: string }[]; sales: unknown[] }) =>
  lead.stage === "won" || parts.sales.length > 0 || parts.proposals.some((p) => p.status === "accepted");

export type ClientRow = { lead: Lead; journey: Journey; title: string; price_cents: number; lastPaid: string | null };

/** Every client with their journey, for the Clients page. */
export async function listClients(today = todayHere()): Promise<ClientRow[]> {
  const [sales, accepted, won] = await Promise.all([
    db().from("crm_sales").select("id,lead_id,title,price_cents").order("closed_on", { ascending: false }).limit(2000),
    db().from("crm_proposals").select("lead_id").eq("status", "accepted").limit(2000),
    db().from("crm_leads").select("id").eq("stage", "won").limit(2000),
  ]).then(([a, b, c]) => [must(a) as SaleRow[], must(b) as { lead_id: number }[], must(c) as { id: number }[]] as const);
  const ids = [...new Set([...sales.map((s) => s.lead_id), ...accepted.map((p) => p.lead_id), ...won.map((l) => l.id)])];
  if (!ids.length) return [];
  const saleIds = sales.map((s) => s.id);
  const [leads, proposals, contracts, payments, shares] = await Promise.all([
    leadsByIds(ids),
    db().from("crm_proposals").select("id,lead_id,status,valid_until,token").in("lead_id", ids).then(must) as Promise<ProposalRow[]>,
    db().from("crm_contracts").select("id,lead_id,status,sent_at,token").in("lead_id", ids).then(must) as Promise<ContractRow[]>,
    db().from("crm_payments").select(PAYMENT_COLUMNS).in("lead_id", ids).order("created_at").order("id").then(must) as Promise<Payment[]>,
    saleIds.length
      ? (db().from("crm_sale_shares").select("sale_id,part,status").in("sale_id", saleIds).eq("part", "work").then(must) as Promise<{ sale_id: number; part: string; status: string }[]>)
      : Promise.resolve([]),
  ]);
  const by = <T extends { lead_id: number }>(rows: T[], id: number) => rows.filter((r) => r.lead_id === id);
  return leads.map((lead) => {
    const mine = by(sales, lead.id);
    const paid = by(payments, lead.id).filter((p) => p.status === "paid" && p.paid_on);
    const journey = journeyOf(
      lead,
      { proposals: by(proposals, lead.id), contracts: by(contracts, lead.id), payments: by(payments, lead.id), sales: mine.map((s) => ({ shares: shares.filter((x) => x.sale_id === s.id) })) },
      today,
    );
    return {
      lead,
      journey,
      title: mine.map((s) => s.title).join(", "),
      price_cents: mine.reduce((sum, s) => sum + Number(s.price_cents), 0),
      lastPaid:
        paid
          .map((p) => p.paid_on!)
          .sort()
          .at(-1) ?? null,
    };
  });
}

/* ------------------------------------------------------------ Needs attention */

const DAY = 86_400_000;
type Named = { crm_leads: { name: string; business: string } | null };
const leadName = (row: Named) => row.crm_leads?.name || row.crm_leads?.business || "A client";

/** Everything going wrong now, for Today, Overview and the daily email. */
export async function needsAttention(now = new Date()): Promise<AttentionItem[]> {
  const today = todayHere(now);
  const ago = (days: number) => new Date(now.getTime() - days * DAY).toISOString();
  const plus = (days: number) => todayHere(new Date(now.getTime() + days * DAY));
  const [payments, contracts, proposals, jobs, partnerLeads, emails] = await Promise.all([
    db()
      .from("crm_payments")
      .select("id,label,invoice_no,amount_usd,due_on,status,client_says_paid_at,crm_leads(name,business)")
      .eq("status", "invoiced")
      .or(`client_says_paid_at.not.is.null,due_on.lt.${today}`)
      .limit(200)
      .then(must) as unknown as Promise<(Named & Omit<AttentionRows["payments"][number], "lead_name">)[]>,
    db().from("crm_contracts").select("id,title,status,sent_at,crm_leads(name,business)").eq("status", "sent").lt("sent_at", ago(3)).limit(200).then(must) as unknown as Promise<
      (Named & Omit<AttentionRows["contracts"][number], "lead_name">)[]
    >,
    db()
      .from("crm_proposals")
      .select("id,title,status,valid_until,crm_leads(name,business)")
      .eq("status", "sent")
      .lte("valid_until", plus(2))
      .gte("valid_until", plus(-7))
      .limit(200)
      .then(must) as unknown as Promise<(Named & Omit<AttentionRows["proposals"][number], "lead_name">)[]>,
    db()
      .from("crm_sale_shares")
      .select("id,work,due_on,status,person:crm_people(name),sale:crm_sales(title,crm_leads(name,business))")
      .eq("part", "work")
      .neq("status", "delivered")
      .lt("due_on", today)
      .limit(200)
      .then(must) as unknown as Promise<{ id: number; work: string; due_on: string | null; status: string; person: { name: string } | null; sale: (Named & { title: string }) | null }[]>,
    db().from("crm_leads").select("id,name,business,stage,created_at,brought_by").eq("stage", "new").not("brought_by", "is", null).lt("created_at", ago(2)).limit(200).then(must) as unknown as Promise<
      { id: number; name: string; business: string; stage: string; created_at: string; brought_by: number }[]
    >,
    db()
      .from("crm_emails")
      .select("id,lead_id,subject,status,direction,created_at,crm_leads(name,business)")
      .eq("direction", "out")
      .in("status", ["failed", "bounced"])
      .gte("created_at", ago(7))
      .limit(200)
      .then(must) as unknown as Promise<(Named & Omit<AttentionRows["emails"][number], "lead_name">)[]>,
  ]);
  const partners = partnerLeads.length
    ? (must(
        await db()
          .from("crm_people")
          .select("id,name")
          .in("id", [...new Set(partnerLeads.map((l) => l.brought_by))]),
      ) as { id: number; name: string }[])
    : [];
  const rows: AttentionRows = {
    payments: payments.map(({ crm_leads, ...p }) => ({ ...p, lead_name: leadName({ crm_leads }) })),
    contracts: contracts.map(({ crm_leads, ...c }) => ({ ...c, lead_name: leadName({ crm_leads }) })),
    proposals: proposals.map(({ crm_leads, ...p }) => ({ ...p, lead_name: leadName({ crm_leads }) })),
    jobs: jobs.map((j) => ({
      id: j.id,
      work: j.work || j.sale?.title || "",
      due_on: j.due_on,
      status: j.status,
      person_name: j.person?.name ?? "",
      lead_name: j.sale ? leadName(j.sale) : "A client",
    })),
    partnerLeads: partnerLeads.map((l) => ({ ...l, partner_name: partners.find((p) => p.id === l.brought_by)?.name ?? "" })),
    emails: emails.map(({ crm_leads, ...e }) => ({ ...e, lead_name: crm_leads ? leadName({ crm_leads }) : "" })),
  };
  return attentionItems(rows, today, now);
}

/** Where the daily email goes: the address set for it, or the email on your profile. */
export async function alertAddress(settings?: JourneySettings) {
  const s = settings ?? (await getJourneySettings());
  return s.alertTo || (await getContent()).profile.email || "";
}

/**
 * The daily "Needs attention" email: after 8:00 your time, once a day, and only when something
 * is on the list. `force` sends it now, even when the list is empty, to check it arrives.
 */
export async function attentionEmail(now = new Date(), force = false): Promise<"sent" | "nothing" | "not yet"> {
  const settings = await getJourneySettings();
  if (!force && !settings.dailyAlert) return "not yet";
  const to = await alertAddress(settings);
  if (!to) throw new Error("Add the address the email goes to.");
  if (!mailReady()) throw new Error("Email isn't set up yet.");
  const today = todayHere(now);
  const hour = Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hourCycle: "h23", timeZone: ZONE }).format(now));
  if (!force && (hour < 8 || (await getFlag("attention_day")) === today)) return "not yet";
  const items = await needsAttention(now);
  if (!items.length && !force) {
    await setFlag("attention_day", today);
    return "nothing";
  }
  const subject = items.length ? `Needs attention: ${items.length} thing${items.length === 1 ? "" : "s"}` : "Needs attention: nothing today";
  const body = items.length
    ? `Good morning. These need you today.\n\n${attentionText(items)}\n\n[Open Sales today](${absolute("/admin/crm")})`
    : `Good morning. Nothing needs you today: no late invoices, unsigned contracts, late jobs or failed emails.\n\n[Open Sales today](${absolute("/admin/crm")})`;
  const email = writtenEmail(await getLook(), subject, body, "You get this each morning when something needs you. Switch it off in Automatic steps.");
  await sendMail({ to, subject: email.subject, text: email.text, html: email.html, tags: { kind: "needs-attention" } }, `attention-${today}${force ? `-${now.getTime()}` : ""}`);
  if (!force) await setFlag("attention_day", today);
  return "sent";
}

/* ------------------------------------------------------------ Registered */

let registered = false;

export function registerJourney() {
  if (registered) return;
  registered = true;
  onPass("needs attention", async (now) => {
    const settings = await getJourneySettings();
    if (!settings.dailyAlert || !mailReady() || !(await alertAddress(settings))) return;
    await attentionEmail(now);
  });
}
