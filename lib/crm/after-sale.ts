import "server-only";
import { z } from "zod";
import { getOffer } from "@/lib/content";
import { packagesOf } from "@/lib/offer";
import type { SiteCheckInput } from "@/lib/schemas/public";
import { paymentSchema, proposalSchema } from "@/lib/schemas/crm";

// The form schemas live with the forms, so the browser can check them too.
export { paymentSchema, proposalSchema };
import { absolute } from "@/lib/site";
import { supabase } from "@/lib/supabase";
import { agentsReady, draftEmail, writeProposalText } from "./agents";
import { addActivities, addJob, createLead, findLeadByEmail, getLead, updateLead } from "./db";
import { addDraft, getLook, onJob, onPass, sendToLead } from "./email";
import { fillDoc } from "@/lib/documents/fill";
import { proposalValues } from "@/lib/documents/kinds";
import { PLAN_LABEL, paymentParts, proposalModel, type PaymentPlan } from "@/lib/documents/model";
import { documentPdf, pdfName } from "@/lib/documents/pdf";
import { docBrand, getDetails, getDocTemplates } from "@/lib/documents/store";
import { mailReady, sendMail } from "./mail";
import { siteCheckReport } from "@/lib/emails";
import { checkSite, type SiteReport } from "./site-check";
import { createSale, latestSaleId } from "./sales";
import { firstName } from "./email-schema";
import { formatDay, todayHere, type Lead, type Stage } from "./schema";

/**
 * Phase 3 of the CRM: the free website check on /hire, personal links that
 * show when a lead looks at the prices, proposals with an Accept button,
 * the payment tracker and the follow-ups after a project is delivered.
 */

const db = () => supabase();
const DAY = 86_400_000;
const addDays = (days: number, from = new Date()) => todayHere(new Date(from.getTime() + days * DAY));

function must<T>(result: { data: T; error: { message: string } | null }): T {
  if (result.error) throw new Error(result.error.message);
  return result.data;
}

/* ------------------------------------------------------- Website check */

/** 100 for a site with nothing to fix, less for each problem by how much it costs the business. */
export function siteScore(report: SiteReport) {
  if (report.error) return 0;
  const weight: Record<string, number> = { down: 40, https: 15, slow: 15, heavy: 5, mobile: 20, booking: 10, contact: 10, seo: 5, alt: 5 };
  return Math.max(0, 100 - report.problems.reduce((sum, p) => sum + (weight[p.key] ?? 5), 0));
}

export type SiteCheckResult = { report: SiteReport; score: number; emailed: boolean };

/** Runs the check a visitor asked for, emails them the report and adds them as a scored lead. */
export async function websiteCheck(input: Pick<SiteCheckInput, "url" | "name" | "email" | "business">): Promise<SiteCheckResult> {
  const report = await checkSite(input.url);
  const score = siteScore(report);
  if (report.error) return { report, score, emailed: false };

  const problems = report.problems.map((p) => ({ title: p.title, detail: p.detail }));
  const link = report.finalUrl;
  const summary = `Asked for the free website check of ${link}. Score ${score}/100.`;
  const existing = await findLeadByEmail(input.email);
  let leadId: number;
  if (existing) {
    leadId = existing.id;
    await updateLead(leadId, { ...(existing.link ? {} : { link }), ...(existing.business ? {} : { business: input.business }), next_step: "Follow up on their website check", next_step_on: todayHere(), ...(existing.stage === "lost" || existing.stage === "new" ? { stage: "replied" as Stage } : {}) });
    await addActivities([{ lead_id: leadId, kind: "form", body: summary }]);
  } else {
    leadId = await createLead({ name: input.name, email: input.email.toLowerCase(), business: input.business, link, source: "website", stage: "replied", next_step: "Follow up on their website check", next_step_on: todayHere() }, { kind: "form", body: summary });
  }
  await db().from("crm_leads").update({ site_score: score, problems: problems.slice(0, 5) }).eq("id", leadId);
  // The research agent reads the page properly on the next hourly pass.
  if (agentsReady()) await addJob(leadId, "research", new Date());

  let emailed = false;
  if (mailReady()) {
    try {
      const mail = siteCheckReport({ name: input.name, url: report.finalUrl, score, problems, seconds: report.ms / 1000, builtWith: report.builtWith }, await getLook());
      await sendMail({ to: input.email, subject: mail.subject, text: mail.text, html: mail.html }, `site-check-${leadId}-${todayHere()}`);
      emailed = true;
      await addActivities([{ lead_id: leadId, kind: "email_out", body: "Sent the website check report they asked for." }]);
    } catch (error) {
      console.error("Emailing the website check failed", error);
    }
  }
  return { report, score, emailed };
}

/* ------------------------------------------------------ Personal links */

/** Pages a personal link may open. Anything else goes to /hire. */
export function safeTarget(raw: string | null | undefined) {
  const path = (raw ?? "").trim();
  if (/^\/(hire|work)?(#[\w-]{1,40})?$/.test(path) || /^\/work\/[a-z0-9-]{1,80}(#[\w-]{1,40})?$/.test(path)) return path;
  return "/hire";
}

export const personalLink = (lead: Pick<Lead, "token">, path = "/hire") => absolute(`/r/${lead.token}${path === "/hire" ? "" : `?to=${encodeURIComponent(path)}`}`);

/** A lead opened their personal link. Notes it once an hour per page, and flags prices visits. */
export async function recordVisit(token: string, path: string) {
  if (!/^[0-9a-f-]{36}$/i.test(token)) return;
  const { data: lead } = await db().from("crm_leads").select("id,stage,next_step_on").eq("token", token).maybeSingle();
  if (!lead) return;
  const now = new Date();
  const page = path.split("#")[0] || "/";
  const body = `Opened ${page === "/hire" ? "the prices page" : page}`;
  const { data: recent } = await db().from("crm_activities").select("id").eq("lead_id", lead.id).eq("kind", "visit").eq("body", body).gte("created_at", new Date(now.getTime() - 3_600_000).toISOString()).limit(1);
  await db().from("crm_leads").update({ last_visit_at: now.toISOString() }).eq("id", lead.id);
  if (recent?.length) return;
  await addActivities([{ lead_id: lead.id, kind: "visit", body }]);
  if (page === "/hire" && ["contacted", "replied", "proposal_sent"].includes(lead.stage)) {
    await updateLead(lead.id, { next_step: "They looked at the prices: follow up", next_step_on: todayHere(now) });
  }
}

/* ----------------------------------------------------------- Proposals */

export { PLAN_LABEL, paymentParts, type PaymentPlan };

export type Proposal = {
  id: number;
  lead_id: number;
  token: string;
  package: string;
  title: string;
  intro: string;
  scope: string[];
  price_usd: number;
  timeline: string;
  payment_plan: PaymentPlan;
  valid_until: string | null;
  terms: string;
  status: "draft" | "sent" | "accepted" | "declined" | "withdrawn";
  sent_at: string | null;
  viewed_at: string | null;
  accepted_at: string | null;
  accepted_name: string;
  created_at: string;
  updated_at: string;
};


const PROPOSAL_COLUMNS = "id,lead_id,token,package,title,intro,scope,price_usd,timeline,payment_plan,valid_until,terms,status,sent_at,viewed_at,accepted_at,accepted_name,created_at,updated_at";

export const listProposals = async (leadId: number) => must(await db().from("crm_proposals").select(PROPOSAL_COLUMNS).eq("lead_id", leadId).order("created_at", { ascending: false })) as Proposal[];
export const getProposal = async (id: number) => must(await db().from("crm_proposals").select(PROPOSAL_COLUMNS).eq("id", id).maybeSingle()) as Proposal | null;
export async function proposalByToken(token: string) {
  if (!/^[0-9a-f-]{36}$/i.test(token)) return null;
  return must(await db().from("crm_proposals").select(PROPOSAL_COLUMNS).eq("token", token).maybeSingle()) as Proposal | null;
}
export const proposalUrl = (p: Pick<Proposal, "token">) => absolute(`/proposal/${p.token}`);
const priceOf = (price: string) => Number(price.replace(/[^\d]/g, "")) || 0;

/** A draft proposal filled in from one of the packages on /hire, its words from your templates. */
export async function createProposal(leadId: number, packageName: string) {
  const lead = await getLead(leadId);
  if (!lead) throw new Error("That lead no longer exists.");
  const [offer, templates, details] = await Promise.all([getOffer(), getDocTemplates(), getDetails()]);
  const pack = packagesOf(offer).find((p) => p.name === packageName);
  const draft = {
    title: pack ? `${pack.name}${lead.business ? ` for ${lead.business}` : ""}` : `Proposal${lead.business ? ` for ${lead.business}` : ""}`,
    price_usd: pack ? priceOf(pack.price) : lead.value_usd,
    timeline: pack?.time ?? "",
    payment_plan: (pack?.payment ?? "half") as PaymentPlan,
    valid_until: addDays(14),
  };
  const values = proposalValues(draft, lead, { myName: details.name, package: pack?.name ?? "", packageSummary: pack?.gets ?? "" });
  const row = {
    ...draft,
    lead_id: leadId,
    package: pack?.name ?? "",
    intro: fillDoc(templates.proposal_intro.body, values).slice(0, 10000),
    terms: fillDoc(templates.proposal_terms.body, values).slice(0, 20000),
    scope: pack ? [...pack.includes, ...lead.problems.slice(0, 3).map((p) => `Fix: ${p.title.toLowerCase()}`)] : ["What we agreed on the call"],
  };
  const { id } = must(await db().from("crm_proposals").insert(row).select("id").single()) as { id: number };
  return id;
}

/** Every proposal, newest first, with who it's for: the Proposals page. */
export async function listAllProposals() {
  const rows = must(await db().from("crm_proposals").select(`${PROPOSAL_COLUMNS},crm_leads(name,business,email)`).order("created_at", { ascending: false }).limit(1000)) as unknown as (Proposal & {
    crm_leads: { name: string; business: string; email: string } | null;
  })[];
  return rows.map(({ crm_leads, ...p }) => ({ ...p, lead_name: crm_leads?.name ?? "", lead_business: crm_leads?.business ?? "", lead_email: crm_leads?.email ?? "" }));
}

/** The values a proposal's email and template placeholders fill with. */
export async function proposalFill(p: Proposal, lead: Pick<Lead, "name" | "business">) {
  const [details, offer] = await Promise.all([getDetails(), getOffer()]);
  const pack = packagesOf(offer).find((x) => x.name === p.package);
  return proposalValues(p, lead, { myName: details.name, package: p.package, packageSummary: pack?.gets ?? "", link: proposalUrl(p) });
}

/** The proposal as a document model, for its page, the preview and the PDF. */
export const proposalDoc = (p: Proposal, lead: Pick<Lead, "name" | "business" | "email">) => proposalModel(p, lead, todayHere());

/**
 * Emails the proposal to the client, in your email look, with the PDF attached, then marks it
 * sent. The words come from the editor on the proposal's page (your template, filled in).
 */
export async function emailProposal(id: number, mail: { subject: string; body: string }) {
  const p = await getProposal(id);
  if (!p) throw new Error("That proposal no longer exists.");
  if (p.status === "accepted" || p.status === "withdrawn" || p.status === "declined") throw new Error("This proposal is closed, so it can't be sent again.");
  const lead = await getLead(p.lead_id);
  if (!lead) throw new Error("That lead no longer exists.");
  if (!lead.email) throw new Error("Add their email address on the lead first.");
  const { look, details } = await docBrand();
  const model = proposalDoc(p, lead);
  const pdf = await documentPdf(model, look, details);
  await sendToLead(lead, { subject: mail.subject, body: mail.body, origin: "manual", automatic: false, attachments: [{ filename: pdfName(model), content: pdf }] });
  if (p.status === "draft") await markProposalSent(id);
}

/** The writer agent rewrites the intro and the list of what they get from the lead's notes and emails. */
export async function writeProposalWithAgent(id: number) {
  const p = await getProposal(id);
  if (!p) throw new Error("That proposal no longer exists.");
  if (p.status === "accepted") throw new Error("It was accepted already, so it can't change.");
  const text = await writeProposalText(p.lead_id, { title: p.title, package: p.package, scope: p.scope, price: p.price_usd, timeline: p.timeline });
  must(await db().from("crm_proposals").update({ intro: text.intro.slice(0, 4000), scope: text.scope.slice(0, 30).map((s) => s.slice(0, 300)), updated_at: new Date().toISOString() }).eq("id", id));
}

export async function saveProposal(id: number, input: z.infer<typeof proposalSchema>) {
  const current = await getProposal(id);
  if (!current) throw new Error("That proposal no longer exists.");
  if (current.status === "accepted") throw new Error("It was accepted already, so it can't change.");
  if (current.status !== "draft" && current.status !== "sent") throw new Error("It's closed, so it can't change. Start a new proposal from the lead's page.");
  must(await db().from("crm_proposals").update({ ...input, valid_until: input.valid_until || null, updated_at: new Date().toISOString() }).eq("id", id));
}

/** Marks it sent: the lead moves to Proposal sent and takes its price. */
export async function markProposalSent(id: number) {
  const p = await getProposal(id);
  if (!p) throw new Error("That proposal no longer exists.");
  if (p.status === "accepted") throw new Error("It was accepted already.");
  must(await db().from("crm_proposals").update({ status: "sent", sent_at: new Date().toISOString(), updated_at: new Date().toISOString() }).eq("id", id));
  const lead = await getLead(p.lead_id);
  await updateLead(p.lead_id, {
    ...(lead && ["new", "contacted", "replied", "call_booked"].includes(lead.stage) ? { stage: "proposal_sent" as Stage } : {}),
    value_usd: p.price_usd,
    ...(p.package ? { package: p.package } : {}),
    next_step: "Check they read the proposal",
    next_step_on: addDays(2),
  });
  await addActivities([{ lead_id: p.lead_id, kind: "proposal", body: `Proposal sent: ${p.title}, $${p.price_usd.toLocaleString("en-US")}. ${proposalUrl(p)}` }]);
}

export async function withdrawProposal(id: number) {
  const p = await getProposal(id);
  if (!p || p.status === "accepted") throw new Error("An accepted proposal can't be withdrawn.");
  must(await db().from("crm_proposals").update({ status: "withdrawn", updated_at: new Date().toISOString() }).eq("id", id));
}

/** The client opened the page. Only the first open is noted. */
export async function proposalViewed(p: Proposal) {
  if (p.viewed_at || p.status !== "sent") return;
  const { data } = await db().from("crm_proposals").update({ viewed_at: new Date().toISOString() }).eq("id", p.id).is("viewed_at", null).select("id");
  if (data?.length) await addActivities([{ lead_id: p.lead_id, kind: "visit", body: `Opened the proposal "${p.title}"` }]);
}

/** The client accepted on the proposal page: notes it and plans the payments. No money is taken here. */
export async function acceptProposal(token: string, name: string) {
  const p = await proposalByToken(token);
  if (!p) throw new Error("This proposal doesn't exist.");
  if (p.status === "accepted") return p;
  if (p.status !== "sent") throw new Error("This proposal isn't open any more. Please get in touch.");
  if (p.valid_until && p.valid_until < todayHere()) throw new Error("This proposal has expired. Please get in touch for a new one.");
  const { data } = await db().from("crm_proposals").update({ status: "accepted", accepted_at: new Date().toISOString(), accepted_name: name.slice(0, 200), updated_at: new Date().toISOString() }).eq("id", p.id).eq("status", "sent").select("id");
  if (!data?.length) return p;
  const parts = paymentParts(p.price_usd, p.payment_plan);
  const due = await dueDate();
  must(
    await db()
      .from("crm_payments")
      .insert(parts.map((part, i) => ({ lead_id: p.lead_id, proposal_id: p.id, label: part.label, amount_usd: part.amount, status: i === 0 ? "invoiced" : "planned", due_on: i === 0 ? due : null }))),
  );
  // The accepted deal becomes a sale with its own money breakdown. A problem here
  // never stops the client's acceptance; the sale can be recorded by hand.
  await createSale(p.lead_id, { title: p.title, price_cents: p.price_usd * 100, closed_on: todayHere(), package: p.package, payment_method_id: null, note: "" }, p.id).catch((error) => console.error("Could not record the sale", error));
  await addActivities([{ lead_id: p.lead_id, kind: "proposal", body: `Accepted by ${name}: ${p.title}, $${p.price_usd.toLocaleString("en-US")}. Payments planned: ${parts.map((x) => `${x.label} $${x.amount.toLocaleString("en-US")}`).join("; ")}.` }]);
  await updateLead(p.lead_id, { next_step: "Send the first invoice and start the work", next_step_on: todayHere() });
  return p;
}

export async function declineProposal(token: string) {
  const p = await proposalByToken(token);
  if (!p || p.status !== "sent") return;
  await db().from("crm_proposals").update({ status: "declined", updated_at: new Date().toISOString() }).eq("id", p.id);
  await addActivities([{ lead_id: p.lead_id, kind: "proposal", body: `Declined the proposal "${p.title}" on the page.` }]);
  await updateLead(p.lead_id, { next_step: "Ask what didn't fit in the proposal", next_step_on: todayHere() });
}

/* ------------------------------------------------------------ Payments */

/**
 * A part of the price. Once invoiced (or paid) it's an invoice: the database gives it a number
 * like INV-2027-0001, and the client sees it at /invoice/[token]. Paid, the same page is their receipt.
 */
export type Payment = {
  id: number;
  lead_id: number;
  proposal_id: number | null;
  sale_id: number | null;
  label: string;
  amount_usd: number;
  due_on: string | null;
  status: "planned" | "invoiced" | "paid" | "cancelled";
  paid_on: string | null;
  reminded_at: string | null;
  note: string;
  created_at: string;
  invoice_no: string | null;
  token: string;
  issued_on: string | null;
  /** The words under the amount; null while it still follows your invoice template. */
  notes: string | null;
  sent_at: string | null;
  viewed_at: string | null;
  client_says_paid_at: string | null;
  proof_path: string | null;
};

export const PAYMENT_COLUMNS =
  "id,lead_id,proposal_id,sale_id,label,amount_usd,due_on,status,paid_on,reminded_at,note,created_at,invoice_no,token,issued_on,notes,sent_at,viewed_at,client_says_paid_at,proof_path";

export const isLate = (p: Payment, today = todayHere()) => p.status === "invoiced" && Boolean(p.due_on) && p.due_on! < today;

/** The client's page for an invoice, and their receipt once it's paid. */
export const invoiceUrl = (p: Pick<Payment, "token">) => absolute(`/invoice/${p.token}`);

/** The due date for an invoice sent today, from the days to pay in your document details. */
export const dueDate = async (from = new Date()) => addDays((await getDetails()).dueDays, from);

/** An invoice added without a due date is due in your days to pay; a planned part waits for one. */
export const dueFor = async (input: { due_on: string; status: "planned" | "invoiced" }) => input.due_on || (input.status === "invoiced" ? await dueDate() : null);

export const leadPayments = async (leadId: number) => must(await db().from("crm_payments").select(PAYMENT_COLUMNS).eq("lead_id", leadId).order("created_at").order("id")) as Payment[];

/** A payment added on the lead page pays for the lead's newest sale, if there is one. */
export async function addPayment(leadId: number, input: z.infer<typeof paymentSchema>) {
  const saleId = await latestSaleId(leadId).catch(() => null);
  const due = await dueFor(input);
  must(await db().from("crm_payments").insert({ lead_id: leadId, sale_id: saleId, label: input.label, amount_usd: input.amount_usd, due_on: due, status: input.status }));
  await addActivities([{ lead_id: leadId, kind: "payment", body: `${input.status === "invoiced" ? "Invoiced" : "Planned"}: ${input.label}, $${input.amount_usd.toLocaleString("en-US")}${due ? `, due ${due}` : ""}.` }]);
}

export async function getPayment(id: number) {
  const p = must(await db().from("crm_payments").select(PAYMENT_COLUMNS).eq("id", id).maybeSingle()) as Payment | null;
  if (!p) throw new Error("That payment no longer exists.");
  return p;
}

/** Turns a planned part into an invoice: it gets its number and is due in your days to pay. Returns the due date. */
export async function invoicePayment(id: number, dueOn?: string) {
  const p = await getPayment(id);
  if (p.status !== "planned") throw new Error("Only a planned payment can be invoiced.");
  const due = dueOn ?? (await dueDate());
  const { data } = await db().from("crm_payments").update({ status: "invoiced", due_on: due }).eq("id", id).eq("status", "planned").select("invoice_no");
  const number = (data as { invoice_no: string | null }[] | null)?.[0]?.invoice_no;
  await addActivities([{ lead_id: p.lead_id, kind: "payment", body: `Invoiced${number ? ` ${number}` : ""}: ${p.label}, $${p.amount_usd.toLocaleString("en-US")}, due ${due}.` }]);
  return due;
}

/** The money arrived. The first payment from a lead marks them Won. Returns the paid payment. */
export async function markPaid(id: number, paidOn = todayHere(), proofPath: string | null = null): Promise<Payment | null> {
  const p = await getPayment(id);
  if (p.status === "paid") return null;
  if (p.status === "cancelled") throw new Error("This invoice was cancelled. Add a new payment instead.");
  const update = { status: "paid" as const, paid_on: paidOn, ...(proofPath ? { proof_path: proofPath } : {}) };
  const rows = must(await db().from("crm_payments").update(update).eq("id", id).neq("status", "paid").select(PAYMENT_COLUMNS)) as Payment[];
  if (!rows.length) return null;
  await addActivities([
    { lead_id: p.lead_id, kind: "payment", body: `Paid${rows[0].invoice_no ? ` ${rows[0].invoice_no}` : ""}: ${p.label}, $${p.amount_usd.toLocaleString("en-US")}${proofPath ? ", with proof" : ""}.` },
  ]);
  const lead = await getLead(p.lead_id);
  if (lead && lead.stage !== "won") await updateLead(lead.id, { stage: "won", next_step: "Start the work", next_step_on: todayHere() });
  // "Check invoice … is paid" is done now, so the lead's next step moves on (or clears once all is paid).
  else if (lead && rows[0].invoice_no && (lead.next_step ?? "").includes(rows[0].invoice_no)) {
    const open = must(await db().from("crm_payments").select("id").eq("lead_id", lead.id).in("status", ["planned", "invoiced"]).limit(1)) as { id: number }[];
    await updateLead(lead.id, open.length ? { next_step: lead.delivered_on ? "Send the rest of the invoices" : "Start the work", next_step_on: todayHere() } : { next_step: "", next_step_on: "" });
  }
  return rows[0];
}

/** Cancelled: nothing is owed on it. An invoice keeps its number, and its page says it was cancelled. */
export async function cancelPayment(id: number) {
  const p = await getPayment(id);
  if (p.status === "paid") throw new Error("A paid invoice stays as it is: it's the client's receipt.");
  if (p.status === "cancelled") return;
  must(await db().from("crm_payments").update({ status: "cancelled" }).eq("id", id));
  await addActivities([{ lead_id: p.lead_id, kind: "payment", body: `Cancelled${p.invoice_no ? ` ${p.invoice_no}` : ""}: ${p.label}.` }]);
}

/** Late payments get a polite reminder draft in the inbox, at most once a week each. */
async function paymentReminderPass(now: Date) {
  const today = todayHere(now);
  const weekAgo = new Date(now.getTime() - 7 * DAY).toISOString();
  // Not the ones the client says they've paid: those wait for you to check, not for a reminder.
  const late = must(
    await db().from("crm_payments").select(PAYMENT_COLUMNS).eq("status", "invoiced").lt("due_on", today).is("client_says_paid_at", null).or(`reminded_at.is.null,reminded_at.lt.${weekAgo}`).limit(20),
  ) as Payment[];
  for (const p of late) {
    const lead = await getLead(p.lead_id);
    if (!lead) continue;
    if (lead.email) {
      const what = p.invoice_no ? `invoice ${p.invoice_no}` : "the invoice";
      const body = [
        `Hi ${firstName(lead.name)},`,
        "",
        `A quick reminder about ${what} for ${p.label.toLowerCase()} ($${p.amount_usd.toLocaleString("en-US")}), which was due on ${formatDay(p.due_on!)}. It's here, with how to pay:`,
        "",
        `[See the invoice](${invoiceUrl(p)})`,
        "",
        "If it's already on its way, thank you and please ignore this. If anything is unclear, just reply.",
        "",
        "Mehboob",
      ].join("\n");
      await addDraft(lead, {
        subject: `Invoice reminder: ${p.invoice_no ?? p.label}`,
        body,
        origin: "rule",
        note: `Payment ${Math.round((now.getTime() - Date.parse(`${p.due_on}T12:00:00Z`)) / DAY)} days late.`,
      });
    }
    await db().from("crm_payments").update({ reminded_at: now.toISOString() }).eq("id", p.id);
    await updateLead(lead.id, { next_step: `Payment late: ${p.label}`, next_step_on: today });
  }
}

/* ------------------------------------------------- After the project */

/** The project went live: invoice what's left and plan the testimonial, referral and check-in. */
/**
 * Delivered: what's still planned is invoiced, and (unless switched off in Automatic steps) the
 * testimonial, referral and check-in drafts are planned. Returns the payments it invoiced.
 */
export async function markDelivered(leadId: number, on = todayHere(), asks = true): Promise<number[]> {
  const lead = await getLead(leadId);
  if (!lead) throw new Error("That lead no longer exists.");
  await db().from("crm_leads").update({ delivered_on: on }).eq("id", leadId);
  const planned = (await leadPayments(leadId)).filter((p) => p.status === "planned");
  const due = await dueDate();
  for (const p of planned) await invoicePayment(p.id, due);
  await db().from("crm_jobs").delete().eq("lead_id", leadId).in("kind", ["ask_testimonial", "ask_referral", "check_in"]).is("done_at", null);
  if (asks) {
    const base = Date.parse(`${on}T09:00:00Z`);
    await addJob(leadId, "ask_testimonial", new Date(base + 3 * DAY));
    await addJob(leadId, "ask_referral", new Date(base + 14 * DAY));
    await addJob(leadId, "check_in", new Date(base + 90 * DAY));
  }
  const invoiced = planned.length ? ` Invoiced ${planned.map((p) => p.label.toLowerCase()).join(", ")}.` : "";
  const followUps = asks ? " Testimonial ask in 3 days, referral ask in 14, check-in in 90 (drafts in the inbox)." : "";
  await addActivities([{ lead_id: leadId, kind: "auto", body: `Delivered on ${on}.${invoiced}${followUps}` }]);
  return planned.map((p) => p.id);
}

const AFTER: Record<string, { purpose: string; subject: string; body: (lead: Lead) => string; step: string }> = {
  ask_testimonial: {
    purpose: "Ask for a two or three sentence testimonial about working together, now that the project is live. Make it easy: offer to write a draft they can edit.",
    subject: "a small favour",
    body: (l) => `Hi ${firstName(l.name)},\n\nNow that it's live, would you write two or three sentences about working together? I'd put them on my site. If it's easier, I can draft something for you to change.\n\nMehboob`,
    step: "Collect the testimonial",
  },
  ask_referral: {
    purpose: "Ask whether they know one other business owner who could use a website or app like theirs. Short and low pressure.",
    subject: "one quick question",
    body: (l) => `Hi ${firstName(l.name)},\n\nHow is everything running? If you know another business owner who could use something similar, I'd be glad to help them too. No pressure at all.\n\nMehboob`,
    step: "Follow up on the referral ask",
  },
  check_in: {
    purpose: "A friendly check-in three months after launch: ask how the website or app is doing and whether anything needs changing. Mention the Care Plan only in passing.",
    subject: "how is it going?",
    body: (l) => `Hi ${firstName(l.name)},\n\nIt's been about three months since we launched. How is it working for you? If anything needs changing, or you'd like me to keep it updated each month, just reply.\n\nMehboob`,
    step: "Reply to the check-in",
  },
};

async function afterProjectJob(kind: string, lead: Lead | null) {
  const plan = AFTER[kind];
  if (!lead || !plan || !lead.email) return;
  let drafted = false;
  if (agentsReady()) drafted = await draftEmail(lead.id, plan.purpose).then(() => true).catch(() => false);
  if (!drafted) await addDraft(lead, { subject: plan.subject, body: plan.body(lead), origin: "rule", note: "After the project." });
  await updateLead(lead.id, { next_step: `Approve the email, then: ${plan.step.toLowerCase()}`, next_step_on: todayHere() });
}

/* --------------------------------------------------------- Registered */

let registered = false;

export function registerAfterSale() {
  if (registered) return;
  registered = true;
  onPass("payment reminders", (now) => paymentReminderPass(now));
  for (const kind of Object.keys(AFTER)) onJob(kind, (_job, lead) => afterProjectJob(kind, lead));
}

