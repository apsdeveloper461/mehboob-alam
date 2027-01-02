import "server-only";
import type { z } from "zod";
import { getContent } from "@/lib/content";
import { fillDoc } from "@/lib/documents/fill";
import { contractFingerprint } from "@/lib/documents/fingerprint";
import { contractValues } from "@/lib/documents/kinds";
import { contractModel, UNSIGNED_DAYS, unfilledParts, type Client, type ContractDoc } from "@/lib/documents/model";
import { documentPdf, pdfName } from "@/lib/documents/pdf";
import { docBrand, getDetails, getDocTemplates } from "@/lib/documents/store";
import { writtenEmail } from "@/lib/email-look";
import type { contractSchema } from "@/lib/schemas/crm";
import { absolute } from "@/lib/site";
import { supabase } from "@/lib/supabase";
import { listProposals, type Proposal } from "./after-sale";
import { addActivities, getLead, updateLead } from "./db";
import { addDraft, getLook, onPass, sendToLead } from "./email";
import { firstName } from "./email-schema";
import { mailReady, sendMail } from "./mail";
import { todayHere, type Lead } from "./schema";

/**
 * Contracts your clients sign on your own site. A contract starts from your contract template,
 * usually from the proposal they accepted, and you edit it before sending. Once it's sent its
 * words and parties are frozen. Signing records the typed name, an optional drawn signature, the
 * time, IP address and browser, and a fingerprint of the exact text, then emails both of you the
 * signed PDF.
 */

const db = () => supabase();
const DAY = 86_400_000;
const addDays = (days: number, from = new Date()) => todayHere(new Date(from.getTime() + days * DAY));

function must<T>(result: { data: T; error: { message: string } | null }): T {
  if (result.error) throw new Error(result.error.message);
  return result.data;
}

export type Contract = ContractDoc & {
  id: number;
  lead_id: number;
  proposal_id: number | null;
  token: string;
  viewed_at: string | null;
  reminded_at: string | null;
  updated_at: string;
};

const COLUMNS =
  "id,lead_id,proposal_id,token,title,scope,price_usd,payment_plan,timeline,body,status,owner_name,client_name,client_business,client_email,sent_at,viewed_at,reminded_at,signed_at,signer_name,signer_ip,signer_agent,signature,fingerprint,created_at,updated_at";

export const listContracts = async (leadId: number) => must(await db().from("crm_contracts").select(COLUMNS).eq("lead_id", leadId).order("created_at", { ascending: false })) as Contract[];
export const getContract = async (id: number) => must(await db().from("crm_contracts").select(COLUMNS).eq("id", id).maybeSingle()) as Contract | null;
export async function contractByToken(token: string) {
  if (!/^[0-9a-f-]{36}$/i.test(token)) return null;
  return must(await db().from("crm_contracts").select(COLUMNS).eq("token", token).maybeSingle()) as Contract | null;
}
export const contractUrl = (c: Pick<Contract, "token">) => absolute(`/contract/${c.token}`);

/** Every contract, newest first, with who it's for: the Contracts page. */
export async function listAllContracts() {
  const rows = must(await db().from("crm_contracts").select(`${COLUMNS},crm_leads(name,business)`).order("created_at", { ascending: false }).limit(1000)) as unknown as (Contract & {
    crm_leads: { name: string; business: string } | null;
  })[];
  return rows.map(({ crm_leads, ...c }) => ({ ...c, lead_name: crm_leads?.name ?? "", lead_business: crm_leads?.business ?? "" }));
}

export const clientOf = (lead: Pick<Lead, "name" | "business" | "email"> | null): Client => ({ name: lead?.name ?? "", business: lead?.business ?? "", email: lead?.email ?? "" });

/** The contract as a document model, for its page, the preview and the PDF. */
export async function contractDoc(c: Contract, lead: Pick<Lead, "name" | "business" | "email"> | null) {
  const details = await getDetails();
  return contractModel(c, clientOf(lead), details.name, todayHere());
}

/** The values a contract's emails fill with. */
export async function contractFill(c: Contract, lead: Pick<Lead, "name" | "business" | "email">) {
  const details = await getDetails();
  const client = c.status === "draft" ? clientOf(lead) : { name: c.client_name, business: c.client_business, email: c.client_email };
  return contractValues(c, client, { myName: details.name, link: contractUrl(c) });
}

/* ------------------------------------------------------------ Making one */

/**
 * A draft contract from your template. It takes the work and price from the given proposal, or
 * the lead's accepted one, or the latest one; with none, from the lead's deal value.
 */
export async function createContract(leadId: number, proposalId?: number | null) {
  const lead = await getLead(leadId);
  if (!lead) throw new Error("That lead no longer exists.");
  const proposals = await listProposals(leadId);
  const from = proposalId ? proposals.find((p) => p.id === proposalId) : (proposals.find((p) => p.status === "accepted") ?? proposals.find((p) => p.status === "sent" || p.status === "draft"));
  if (proposalId && !from) throw new Error("That proposal isn't this lead's.");
  const [templates, details] = await Promise.all([getDocTemplates(), getDetails()]);
  const draft = {
    title: from?.title ?? `Service agreement${lead.business ? ` for ${lead.business}` : ""}`,
    scope: from?.scope.length ? from.scope : ["What we agreed on the call"],
    price_usd: from?.price_usd ?? lead.value_usd ?? 0,
    payment_plan: from?.payment_plan ?? "half",
    timeline: from?.timeline ?? "",
  };
  const values = contractValues(draft, clientOf(lead), { myName: details.name });
  const row = { ...draft, lead_id: leadId, proposal_id: from?.id ?? null, body: fillDoc(templates.contract_body.body, values).slice(0, 60000) };
  const { id } = must(await db().from("crm_contracts").insert(row).select("id").single()) as { id: number };
  await addActivities([{ lead_id: leadId, kind: "contract", body: `Contract draft made${from ? ` from the proposal "${from.title}"` : ""}: ${draft.title}.` }]);
  return id;
}

/** After a proposal is accepted: its contract draft, made once. */
export async function contractFromProposal(p: Pick<Proposal, "id" | "lead_id">) {
  const existing = must(await db().from("crm_contracts").select("id").eq("proposal_id", p.id).neq("status", "void").limit(1)) as { id: number }[];
  if (existing.length) return existing[0].id;
  const id = await createContract(p.lead_id, p.id);
  await updateLead(p.lead_id, { next_step: "Check the contract and send it to sign, with the first invoice", next_step_on: todayHere() });
  return id;
}

export async function saveContract(id: number, input: z.infer<typeof contractSchema>) {
  const current = await getContract(id);
  if (!current) throw new Error("That contract no longer exists.");
  if (current.status !== "draft") throw new Error("Only a draft can change. Once it's sent, void it and start a new one.");
  must(
    await db()
      .from("crm_contracts")
      .update({ ...input, updated_at: new Date().toISOString() })
      .eq("id", id),
  );
}

/* ------------------------------------------------------------ Sending */

function readyToSend(c: Contract, lead: Lead | null): asserts lead is Lead {
  if (!lead) throw new Error("That lead no longer exists.");
  if (c.status !== "draft" && c.status !== "sent") throw new Error(c.status === "signed" ? "It's signed already." : "It's void, so it can't be sent. Start a new contract from the lead's page.");
  const missing = unfilledParts(c.body);
  if (missing.length) throw new Error(`Fill in ${missing.join(", ")} first.`);
}

/** The contract as it is once sent: your name and theirs fixed as they are now. */
function asSent(c: Contract, lead: Lead, myName: string, at: string): Contract {
  if (c.status !== "draft") return c;
  return { ...c, status: "sent", sent_at: at, owner_name: myName, client_name: lead.name, client_business: lead.business, client_email: lead.email };
}

/** Marks it sent, which freezes its words and parties. Used when you share the link yourself. */
export async function markContractSent(id: number) {
  const c = await getContract(id);
  if (!c) throw new Error("That contract no longer exists.");
  if (c.status === "sent") throw new Error("It was sent already.");
  const lead = await getLead(c.lead_id);
  readyToSend(c, lead);
  const details = await getDetails();
  const sent = asSent(c, lead, details.name, new Date().toISOString());
  const { data } = await db()
    .from("crm_contracts")
    .update({
      status: "sent",
      sent_at: sent.sent_at,
      owner_name: sent.owner_name,
      client_name: sent.client_name,
      client_business: sent.client_business,
      client_email: sent.client_email,
      updated_at: sent.sent_at,
    })
    .eq("id", id)
    .eq("status", "draft")
    .select("id");
  if (!data?.length) return;
  await addActivities([{ lead_id: c.lead_id, kind: "contract", body: `Contract sent to sign: ${c.title}. ${contractUrl(c)}` }]);
  await updateLead(c.lead_id, { next_step: "Check they signed the contract", next_step_on: addDays(UNSIGNED_DAYS) });
}

/** Emails it in your email look with the PDF attached, then marks it sent. */
export async function emailContract(id: number, mail: { subject: string; body: string }) {
  const c = await getContract(id);
  if (!c) throw new Error("That contract no longer exists.");
  const lead = await getLead(c.lead_id);
  readyToSend(c, lead);
  if (!lead.email) throw new Error("Add their email address on the lead first.");
  const { look, details } = await docBrand();
  const model = contractModel(asSent(c, lead, details.name, new Date().toISOString()), clientOf(lead), details.name, todayHere());
  const pdf = await documentPdf(model, look, details);
  await sendToLead(lead, { subject: mail.subject, body: mail.body, origin: "manual", automatic: false, attachments: [{ filename: pdfName(model), content: pdf }] });
  if (c.status === "draft") await markContractSent(id);
}

/** Void: the link stops working for signing. A signed contract stays as it is. */
export async function voidContract(id: number) {
  const c = await getContract(id);
  if (!c) throw new Error("That contract no longer exists.");
  if (c.status === "signed") throw new Error("A signed contract stays as it was signed. Start a new one to change the terms.");
  if (c.status === "void") return;
  must(await db().from("crm_contracts").update({ status: "void", updated_at: new Date().toISOString() }).eq("id", id));
  await addActivities([{ lead_id: c.lead_id, kind: "contract", body: `Contract voided: ${c.title}.` }]);
}

/* ------------------------------------------------------------ Signing */

/** The client opened the page. Only the first open is noted. */
export async function contractViewed(c: Contract) {
  if (c.viewed_at || c.status !== "sent") return;
  const { data } = await db().from("crm_contracts").update({ viewed_at: new Date().toISOString() }).eq("id", c.id).is("viewed_at", null).select("id");
  if (data?.length) await addActivities([{ lead_id: c.lead_id, kind: "visit", body: `Opened the contract "${c.title}"` }]);
}

/** The fingerprint of a contract as stored now: the page sends it back, so a changed contract can't be signed unseen. */
export async function currentFingerprint(c: Contract) {
  const [lead, details] = await Promise.all([getLead(c.lead_id), getDetails()]);
  return contractFingerprint(c, clientOf(lead), details.name);
}

/** The client signed on the contract page. */
export async function signContract(token: string, input: { name: string; signature: string; fingerprint: string; ip: string; agent: string }) {
  const c = await contractByToken(token);
  if (!c) throw new Error("This agreement doesn't exist.");
  if (c.status === "signed") return c;
  if (c.status !== "sent") throw new Error("This agreement isn't open for signing any more. Please get in touch.");
  const fingerprint = await currentFingerprint(c);
  if (input.fingerprint !== fingerprint) throw new Error("This agreement changed after you opened it. Reload the page and read it again before signing.");
  const at = new Date().toISOString();
  const signed = {
    status: "signed" as const,
    signed_at: at,
    signer_name: input.name.slice(0, 200),
    signer_ip: input.ip.slice(0, 100),
    signer_agent: input.agent.slice(0, 300),
    signature: input.signature.slice(0, 30000),
    fingerprint,
    updated_at: at,
  };
  const { data } = await db().from("crm_contracts").update(signed).eq("id", c.id).eq("status", "sent").select("id");
  if (!data?.length) return c;
  await addActivities([{ lead_id: c.lead_id, kind: "contract", body: `Signed by ${signed.signer_name}: ${c.title}. Fingerprint ${fingerprint.slice(0, 16)}…` }]);
  await updateLead(c.lead_id, { next_step: "Contract signed: start the work once the first payment is in", next_step_on: todayHere() });
  const done = { ...c, ...signed };
  // A problem with email never undoes the signature; the PDF stays on the page.
  await sendSignedCopies(done).catch((error) => console.error("The signed contract wasn't emailed", error));
  // `fresh`: signed by this call, so the steps that follow a signature run once.
  return { ...done, fresh: true as const };
}

/** The signed PDF to the client (in your template's words) and a copy to you. */
async function sendSignedCopies(c: Contract) {
  if (!mailReady()) return;
  const lead = await getLead(c.lead_id);
  if (!lead) return;
  const [{ look, details }, templates] = await Promise.all([docBrand(), getDocTemplates()]);
  const model = contractModel(c, clientOf(lead), details.name, todayHere());
  const file = { filename: pdfName(model), content: await documentPdf(model, look, details) };
  if (lead.email) {
    const values = await contractFill(c, lead);
    await sendToLead(lead, {
      subject: fillDoc(templates.contract_signed_email.subject, values),
      body: fillDoc(templates.contract_signed_email.body, values),
      origin: "system",
      automatic: false,
      attachments: [file],
    }).catch((error) => console.error("The client's signed copy wasn't sent", error));
  }
  const owner = (await getContent()).profile.email;
  if (!owner) return;
  const who = [c.client_name, c.client_business].filter(Boolean).join(", ");
  const email = writtenEmail(
    await getLook(),
    `Signed: ${c.title}`,
    `${c.signer_name} signed "${c.title}"${who ? ` for ${who}` : ""}. The signed PDF is attached.\n\n[Open it in the CRM](${absolute(`/admin/crm/contracts/${c.id}`)})`,
    "",
  );
  await sendMail({ to: owner, subject: email.subject, text: email.text, html: email.html, tags: { kind: "contract-signed" }, attachments: [file] }, `contract-signed-${c.id}`);
}

/* ------------------------------------------------------------ Reminders */

/** Sent but unsigned for 3 days: a polite reminder draft in Approve emails, at most once a week each. */
async function contractReminderPass(now: Date) {
  const waitedSince = new Date(now.getTime() - UNSIGNED_DAYS * DAY).toISOString();
  const weekAgo = new Date(now.getTime() - 7 * DAY).toISOString();
  const waiting = must(await db().from("crm_contracts").select(COLUMNS).eq("status", "sent").lt("sent_at", waitedSince).or(`reminded_at.is.null,reminded_at.lt.${weekAgo}`).limit(20)) as Contract[];
  if (!waiting.length) return;
  const me = firstName((await getDetails()).name) || "Me";
  for (const c of waiting) {
    const lead = await getLead(c.lead_id);
    if (!lead) continue;
    const days = Math.floor((now.getTime() - Date.parse(c.sent_at!)) / DAY);
    if (lead.email) {
      const body = [
        `Hi ${firstName(lead.name)},`,
        "",
        `A quick reminder about our agreement for ${c.title}. It takes a few minutes to read and sign:`,
        "",
        `[Read and sign](${contractUrl(c)})`,
        "",
        "If anything in it should change, just reply and I'll update it.",
        "",
        me,
      ].join("\n");
      await addDraft(lead, { subject: `Reminder: ${c.title}`, body, origin: "rule", note: `Contract not signed for ${days} days.` });
    }
    await db().from("crm_contracts").update({ reminded_at: now.toISOString() }).eq("id", c.id);
    await updateLead(lead.id, { next_step: `Contract not signed yet: ${c.title}`, next_step_on: todayHere(now) });
  }
}

let registered = false;

export function registerContracts() {
  if (registered) return;
  registered = true;
  onPass("contract reminders", (now) => contractReminderPass(now));
}
