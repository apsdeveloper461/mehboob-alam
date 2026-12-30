import "server-only";
import { z } from "zod";
import { PACKAGES } from "@/lib/offer";
import { absolute } from "@/lib/site";
import { supabase } from "@/lib/supabase";
import { agentsReady, draftEmail, writeProposalText } from "./agents";
import { addActivities, addJob, createLead, findLeadByEmail, getLead, updateLead } from "./db";
import { addDraft, onJob, onPass } from "./email";
import { mailReady, sendMail } from "./mail";
import { checkSite, type SiteReport } from "./site-check";
import { firstName } from "./email-schema";
import { todayHere, type Lead, type Stage } from "./schema";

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

export const siteCheckSchema = z.object({
  url: z.string().trim().min(4, "Add your website address.").max(300),
  name: z.string().trim().min(1, "Add your name.").max(100),
  email: z.email("That email doesn't look right.").max(200),
  business: z.string().trim().max(200),
  consent: z.literal(true, "Tick the box so I can send you the report."),
});

export type SiteCheckResult = { report: SiteReport; score: number; emailed: boolean };

/** Runs the check a visitor asked for, emails them the report and adds them as a scored lead. */
export async function websiteCheck(input: z.infer<typeof siteCheckSchema>): Promise<SiteCheckResult> {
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
    await updateLead(leadId, { ...(existing.link ? {} : { link }), ...(existing.business ? {} : { business: input.business }), next_step: "Follow up on their website check", next_step_on: todayHere(), ...(existing.stage === "lost" ? { stage: "replied" as Stage } : {}) });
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
      await sendMail({ to: input.email, subject: `Your website check: ${score}/100`, text: reportText(input.name, report, score) }, `site-check-${leadId}-${todayHere()}`);
      emailed = true;
      await addActivities([{ lead_id: leadId, kind: "email_out", body: "Sent the website check report they asked for." }]);
    } catch (error) {
      console.error("Emailing the website check failed", error);
    }
  }
  return { report, score, emailed };
}

function reportText(name: string, report: SiteReport, score: number) {
  return [
    `Hi ${firstName(name)},`,
    "",
    `Here is the check of ${report.finalUrl}. It scored ${score} out of 100.`,
    "",
    report.problems.length ? "What could be better:" : "Nothing obvious to fix. Nice work.",
    ...report.problems.map((p) => `- ${p.title}: ${p.detail}`),
    "",
    `It loaded in ${(report.ms / 1000).toFixed(1)} seconds${report.builtWith ? ` and looks built with ${report.builtWith}` : ""}.`,
    "",
    `If you want any of this fixed, reply to this email or book a free 30-minute call: ${absolute("/hire#book")}`,
    "",
    "Mehboob",
    "",
    "--",
    "You got this because you asked for the check on my website. I won't add you to a mailing list.",
  ].join("\n");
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

export type PaymentPlan = "half" | "thirds" | "full";
export const PLAN_LABEL: Record<PaymentPlan, string> = { half: "Half to start, half on delivery", thirds: "Three equal parts as it grows", full: "In full to start" };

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
  status: "draft" | "sent" | "accepted" | "declined" | "withdrawn";
  viewed_at: string | null;
  accepted_at: string | null;
  accepted_name: string;
  created_at: string;
  updated_at: string;
};

export const proposalSchema = z.object({
  title: z.string().trim().min(1, "Add a title.").max(200),
  intro: z.string().trim().max(4000),
  scope: z.array(z.string().trim().min(1).max(300)).min(1, "List at least one thing they get.").max(30),
  price_usd: z.coerce.number().int("Use a whole number.").min(0).max(1_000_000),
  timeline: z.string().trim().max(200),
  payment_plan: z.enum(["half", "thirds", "full"]),
  valid_until: z.union([z.literal(""), z.iso.date("Pick a date.")]),
});

const PROPOSAL_COLUMNS = "id,lead_id,token,package,title,intro,scope,price_usd,timeline,payment_plan,valid_until,status,viewed_at,accepted_at,accepted_name,created_at,updated_at";

export const listProposals = async (leadId: number) => must(await db().from("crm_proposals").select(PROPOSAL_COLUMNS).eq("lead_id", leadId).order("created_at", { ascending: false })) as Proposal[];
export const getProposal = async (id: number) => must(await db().from("crm_proposals").select(PROPOSAL_COLUMNS).eq("id", id).maybeSingle()) as Proposal | null;
export async function proposalByToken(token: string) {
  if (!/^[0-9a-f-]{36}$/i.test(token)) return null;
  return must(await db().from("crm_proposals").select(PROPOSAL_COLUMNS).eq("token", token).maybeSingle()) as Proposal | null;
}
export const proposalUrl = (p: Pick<Proposal, "token">) => absolute(`/proposal/${p.token}`);
const priceOf = (price: string) => Number(price.replace(/[^\d]/g, "")) || 0;

/** A draft proposal filled in from one of the packages on /hire. */
export async function createProposal(leadId: number, packageName: string) {
  const lead = await getLead(leadId);
  if (!lead) throw new Error("That lead no longer exists.");
  const pack = PACKAGES.find((p) => p.name === packageName);
  const intro = pack
    ? `${firstName(lead.name)}, thanks for the call. Here is what I'll build${lead.business ? ` for ${lead.business}` : ""}, by when and for how much. ${pack.gets}`
    : `${firstName(lead.name)}, thanks for the call. Here is what I'll build, by when and for how much.`;
  const row = {
    lead_id: leadId,
    package: pack?.name ?? "",
    title: pack ? `${pack.name}${lead.business ? ` for ${lead.business}` : ""}` : `Proposal${lead.business ? ` for ${lead.business}` : ""}`,
    intro,
    scope: pack ? [...pack.includes, ...lead.problems.slice(0, 3).map((p) => `Fix: ${p.title.toLowerCase()}`)] : ["What we agreed on the call"],
    price_usd: pack ? priceOf(pack.price) : lead.value_usd,
    timeline: pack?.time ?? "",
    payment_plan: (pack?.name === "Custom App" ? "thirds" : "half") as PaymentPlan,
    valid_until: addDays(14),
  };
  const { id } = must(await db().from("crm_proposals").insert(row).select("id").single()) as { id: number };
  return id;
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
  must(await db().from("crm_proposals").update({ ...input, valid_until: input.valid_until || null, updated_at: new Date().toISOString() }).eq("id", id));
}

/** Marks it sent: the lead moves to Proposal sent and takes its price. */
export async function markProposalSent(id: number) {
  const p = await getProposal(id);
  if (!p) throw new Error("That proposal no longer exists.");
  if (p.status === "accepted") throw new Error("It was accepted already.");
  must(await db().from("crm_proposals").update({ status: "sent", updated_at: new Date().toISOString() }).eq("id", id));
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

export function paymentParts(price: number, plan: PaymentPlan) {
  if (plan === "full") return [{ label: "Full payment", amount: price }];
  if (plan === "half") return [{ label: "First half, to start", amount: Math.round(price / 2) }, { label: "Second half, on delivery", amount: price - Math.round(price / 2) }];
  const part = Math.round(price / 3);
  return [{ label: "First part, to start", amount: part }, { label: "Second part, halfway", amount: part }, { label: "Last part, on delivery", amount: price - 2 * part }];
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
  must(
    await db()
      .from("crm_payments")
      .insert(parts.map((part, i) => ({ lead_id: p.lead_id, proposal_id: p.id, label: part.label, amount_usd: part.amount, status: i === 0 ? "invoiced" : "planned", due_on: i === 0 ? addDays(3) : null }))),
  );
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

export type Payment = {
  id: number;
  lead_id: number;
  proposal_id: number | null;
  label: string;
  amount_usd: number;
  due_on: string | null;
  status: "planned" | "invoiced" | "paid" | "cancelled";
  paid_on: string | null;
  reminded_at: string | null;
  note: string;
  created_at: string;
};

export const paymentSchema = z.object({
  label: z.string().trim().min(1, "Say what it's for.").max(200),
  amount_usd: z.coerce.number().int("Use a whole number.").min(1, "Add the amount.").max(1_000_000),
  due_on: z.union([z.literal(""), z.iso.date("Pick a date.")]),
  status: z.enum(["planned", "invoiced"]),
});

const PAYMENT_COLUMNS = "id,lead_id,proposal_id,label,amount_usd,due_on,status,paid_on,reminded_at,note,created_at";

export const isLate = (p: Payment, today = todayHere()) => p.status === "invoiced" && Boolean(p.due_on) && p.due_on! < today;

export const leadPayments = async (leadId: number) => must(await db().from("crm_payments").select(PAYMENT_COLUMNS).eq("lead_id", leadId).order("created_at").order("id")) as Payment[];

export async function allPayments(): Promise<(Payment & { lead_name: string; lead_business: string })[]> {
  const rows = must(await db().from("crm_payments").select(`${PAYMENT_COLUMNS},crm_leads(name,business)`).neq("status", "cancelled").order("due_on", { ascending: true, nullsFirst: false }).limit(500)) as unknown as (Payment & { crm_leads: { name: string; business: string } | null })[];
  return rows.map(({ crm_leads, ...p }) => ({ ...p, lead_name: crm_leads?.name ?? "", lead_business: crm_leads?.business ?? "" }));
}

export async function addPayment(leadId: number, input: z.infer<typeof paymentSchema>) {
  must(await db().from("crm_payments").insert({ lead_id: leadId, label: input.label, amount_usd: input.amount_usd, due_on: input.due_on || null, status: input.status }));
  await addActivities([{ lead_id: leadId, kind: "payment", body: `${input.status === "invoiced" ? "Invoiced" : "Planned"}: ${input.label}, $${input.amount_usd.toLocaleString("en-US")}${input.due_on ? `, due ${input.due_on}` : ""}.` }]);
}

async function getPayment(id: number) {
  const p = must(await db().from("crm_payments").select(PAYMENT_COLUMNS).eq("id", id).maybeSingle()) as Payment | null;
  if (!p) throw new Error("That payment no longer exists.");
  return p;
}

/** Sent the invoice for a planned part: it's now owed, due in a few days. */
export async function invoicePayment(id: number, dueOn = addDays(3)) {
  const p = await getPayment(id);
  if (p.status !== "planned") throw new Error("Only a planned payment can be invoiced.");
  must(await db().from("crm_payments").update({ status: "invoiced", due_on: dueOn }).eq("id", id));
  await addActivities([{ lead_id: p.lead_id, kind: "payment", body: `Invoiced: ${p.label}, $${p.amount_usd.toLocaleString("en-US")}, due ${dueOn}.` }]);
}

/** The money arrived. The first payment from a lead marks them Won. */
export async function markPaid(id: number, paidOn = todayHere()) {
  const p = await getPayment(id);
  if (p.status === "paid") return;
  must(await db().from("crm_payments").update({ status: "paid", paid_on: paidOn }).eq("id", id));
  await addActivities([{ lead_id: p.lead_id, kind: "payment", body: `Paid: ${p.label}, $${p.amount_usd.toLocaleString("en-US")}.` }]);
  const lead = await getLead(p.lead_id);
  if (lead && lead.stage !== "won") await updateLead(lead.id, { stage: "won", next_step: "Start the work", next_step_on: todayHere() });
}

export async function cancelPayment(id: number) {
  const p = await getPayment(id);
  must(await db().from("crm_payments").update({ status: "cancelled" }).eq("id", id));
  await addActivities([{ lead_id: p.lead_id, kind: "payment", body: `Cancelled: ${p.label}.` }]);
}

/** Late payments get a polite reminder draft in the inbox, at most once a week each. */
async function paymentReminderPass(now: Date) {
  const today = todayHere(now);
  const weekAgo = new Date(now.getTime() - 7 * DAY).toISOString();
  const late = must(await db().from("crm_payments").select(PAYMENT_COLUMNS).eq("status", "invoiced").lt("due_on", today).or(`reminded_at.is.null,reminded_at.lt.${weekAgo}`).limit(20)) as Payment[];
  for (const p of late) {
    const lead = await getLead(p.lead_id);
    if (!lead) continue;
    if (lead.email) {
      const body = [`Hi ${firstName(lead.name)},`, "", `A quick reminder about the invoice for ${p.label.toLowerCase()} ($${p.amount_usd.toLocaleString("en-US")}), which was due on ${p.due_on}.`, "", "If it's already on its way, thank you and please ignore this. If anything is unclear, just reply.", "", "Mehboob"].join("\n");
      await addDraft(lead, { subject: `Invoice reminder: ${p.label}`, body, origin: "rule", note: `Payment ${Math.round((now.getTime() - Date.parse(`${p.due_on}T12:00:00Z`)) / DAY)} days late.` });
    }
    await db().from("crm_payments").update({ reminded_at: now.toISOString() }).eq("id", p.id);
    await updateLead(lead.id, { next_step: `Payment late: ${p.label}`, next_step_on: today });
  }
}

/* ------------------------------------------------- After the project */

/** The project went live: invoice what's left and plan the testimonial, referral and check-in. */
export async function markDelivered(leadId: number, on = todayHere()) {
  const lead = await getLead(leadId);
  if (!lead) throw new Error("That lead no longer exists.");
  await db().from("crm_leads").update({ delivered_on: on }).eq("id", leadId);
  const planned = (await leadPayments(leadId)).filter((p) => p.status === "planned");
  for (const p of planned) await invoicePayment(p.id, addDays(3));
  await db().from("crm_jobs").delete().eq("lead_id", leadId).in("kind", ["ask_testimonial", "ask_referral", "check_in"]).is("done_at", null);
  const base = Date.parse(`${on}T09:00:00Z`);
  await addJob(leadId, "ask_testimonial", new Date(base + 3 * DAY));
  await addJob(leadId, "ask_referral", new Date(base + 14 * DAY));
  await addJob(leadId, "check_in", new Date(base + 90 * DAY));
  await addActivities([{ lead_id: leadId, kind: "auto", body: `Delivered on ${on}.${planned.length ? ` Invoiced ${planned.map((p) => p.label.toLowerCase()).join(", ")}.` : ""} Testimonial ask in 3 days, referral ask in 14, check-in in 90 (drafts in the inbox).` }]);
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

