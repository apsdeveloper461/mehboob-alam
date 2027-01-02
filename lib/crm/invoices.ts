import "server-only";
import type { z } from "zod";
import { getContent } from "@/lib/content";
import { deleteFile, readFile } from "@/lib/content/storage";
import { fillDoc, type Values } from "@/lib/documents/fill";
import { invoiceValues } from "@/lib/documents/kinds";
import { invoiceModel, type Client, type PayMethod } from "@/lib/documents/model";
import { documentPdf, pdfName } from "@/lib/documents/pdf";
import { docBrand, getDetails, getDocTemplates } from "@/lib/documents/store";
import { writtenEmail } from "@/lib/email-look";
import type { invoiceSchema } from "@/lib/schemas/crm";
import { absolute } from "@/lib/site";
import { supabase } from "@/lib/supabase";
import { saveProof } from "@/lib/uploads";
import { getPayment, invoiceUrl, markPaid, PAYMENT_COLUMNS, type Payment } from "./after-sale";
import { clientOf } from "./contracts";
import { addActivities, getLead, updateLead } from "./db";
import { getLook, sendToLead } from "./email";
import { mailReady, sendMail } from "./mail";
import { getMethod, listMethods } from "./sales";
import { todayHere, type Lead } from "./schema";

/**
 * Invoices are the payments of a sale once they're invoiced: each has a number, a private page at
 * /invoice/[token] with how to pay, a PDF, and an "I've paid" button for the client. Once it's
 * marked paid, the same page and PDF are the client's receipt, and a "Payment received" email
 * can go with it. The words under the amount follow your invoice template until you change them
 * for one invoice; sending fixes them as sent.
 */

const db = () => supabase();
const money = (n: number) => `$${n.toLocaleString("en-US")}`;
const numberOf = (p: Pick<Payment, "invoice_no" | "label">) => p.invoice_no ?? p.label;

function must<T>(result: { data: T; error: { message: string } | null }): T {
  if (result.error) throw new Error(result.error.message);
  return result.data;
}

export type InvoiceRow = Payment & { lead_name: string; lead_business: string; sale_title: string };

/** Every payment, planned to paid, newest first, with who it's for: the Invoices page. */
export async function listInvoices(): Promise<InvoiceRow[]> {
  const rows = must(
    await db().from("crm_payments").select(`${PAYMENT_COLUMNS},crm_leads(name,business),crm_sales(title)`).order("created_at", { ascending: false }).order("id", { ascending: false }).limit(2000),
  ) as unknown as (Payment & {
    crm_leads: { name: string; business: string } | null;
    crm_sales: { title: string } | null;
  })[];
  return rows.map(({ crm_leads, crm_sales, ...p }) => ({ ...p, lead_name: crm_leads?.name ?? "", lead_business: crm_leads?.business ?? "", sale_title: crm_sales?.title ?? "" }));
}

export async function invoiceByToken(token: string) {
  if (!/^[0-9a-f-]{36}$/i.test(token)) return null;
  return must(await db().from("crm_payments").select(PAYMENT_COLUMNS).eq("token", token).maybeSingle()) as Payment | null;
}

/** A client's page opens only once it's an invoice: planned parts stay private. */
export const isPublic = (p: Pick<Payment, "status" | "invoice_no">) => p.status !== "planned" && Boolean(p.invoice_no);

/**
 * What an invoice needs besides the payment: the project it's for (its sale, or the proposal it
 * came from) and how to pay. How to pay is the sale's payment method when its words are set,
 * otherwise every active method that has them.
 */
export async function invoiceParts(p: Payment): Promise<{ title: string; methods: PayMethod[] }> {
  const [sale, proposal] = await Promise.all([
    p.sale_id ? db().from("crm_sales").select("title,payment_method_id").eq("id", p.sale_id).maybeSingle() : Promise.resolve({ data: null }),
    p.proposal_id ? db().from("crm_proposals").select("title").eq("id", p.proposal_id).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  const s = sale.data as { title: string; payment_method_id: number | null } | null;
  const title = s?.title || (proposal.data as { title: string } | null)?.title || "";
  const usable = (m: { instructions: string; pay_link: string }) => Boolean(m.instructions.trim() || m.pay_link);
  const chosen = await getMethod(s?.payment_method_id ?? null);
  const methods = chosen && usable(chosen) ? [chosen] : (await listMethods()).filter((m) => m.active && usable(m));
  return { title, methods: methods.map(({ name, instructions, pay_link }) => ({ name, instructions, pay_link })) };
}

type Lookup = Pick<Lead, "name" | "business" | "email"> | null;

/** Everything drawn from templates for one invoice, filled in for this client. */
async function prepare(p: Payment, lead: Lookup) {
  const [details, templates, parts] = await Promise.all([getDetails(), getDocTemplates(), invoiceParts(p)]);
  const client: Client = clientOf(lead);
  const values = invoiceValues(p, client, { myName: details.name, title: parts.title, link: invoiceUrl(p) });
  return {
    client,
    parts,
    values,
    templates,
    notes: fillDoc(p.notes ?? templates.invoice_notes.body, values),
    receiptNote: fillDoc(templates.receipt_note.body, values),
  };
}

/** The invoice, or the receipt once paid, as a document model: its page, the preview and the PDF. */
export async function invoiceDoc(p: Payment, lead: Lookup) {
  const ready = await prepare(p, lead);
  return invoiceModel(p, ready.client, { title: ready.parts.title, methods: ready.parts.methods, notes: ready.notes, receiptNote: ready.receiptNote, today: todayHere() });
}

/** The values its emails fill with, and the email that goes with it: the invoice, or the receipt once paid. */
export async function invoiceFill(p: Payment, lead: Lookup): Promise<{ values: Values; mail: { subject: string; body: string }; notes: string; title: string; methods: PayMethod[] }> {
  const ready = await prepare(p, lead);
  const template = p.status === "paid" ? ready.templates.receipt_email : ready.templates.invoice_email;
  return {
    values: ready.values,
    mail: { subject: fillDoc(template.subject, ready.values), body: fillDoc(template.body, ready.values) },
    notes: p.notes ?? ready.templates.invoice_notes.body,
    title: ready.parts.title,
    methods: ready.parts.methods,
  };
}

async function pdfFor(p: Payment, lead: Lookup) {
  const [{ look, details }, model] = await Promise.all([docBrand(), invoiceDoc(p, lead)]);
  return { filename: pdfName(model), content: await documentPdf(model, look, details) };
}

/* ------------------------------------------------------------ Editing */

/** The line, due date and notes, while it's planned or invoiced. Notes equal to the template keep following it. */
export async function saveInvoice(id: number, input: z.infer<typeof invoiceSchema>) {
  const p = await getPayment(id);
  if (p.status === "paid") throw new Error("A paid invoice is the client's receipt, so it stays as it is.");
  if (p.status === "cancelled") throw new Error("A cancelled invoice can't change. Add a new payment instead.");
  const template = (await getDocTemplates()).invoice_notes.body;
  const notes = input.notes.trim() === template.trim() ? null : input.notes;
  must(
    await db()
      .from("crm_payments")
      .update({ label: input.label, due_on: input.due_on || null, notes })
      .eq("id", id)
      .in("status", ["planned", "invoiced"]),
  );
}

/* ------------------------------------------------------------ Sending */

function sendable(p: Payment, lead: Lead | null): asserts lead is Lead {
  if (!lead) throw new Error("That lead no longer exists.");
  if (p.status === "planned") throw new Error("Make it an invoice first, so it has its number and due date.");
  if (p.status === "cancelled") throw new Error("It's cancelled, so there's nothing to send.");
}

/** Marks it sent: its notes are fixed as they read now. Used when you share the link yourself. */
export async function markInvoiceSent(id: number) {
  const p = await getPayment(id);
  const lead = await getLead(p.lead_id);
  sendable(p, lead);
  if (p.status === "paid") throw new Error("It's paid already: send them the receipt instead.");
  if (p.sent_at) throw new Error("It was sent already.");
  const { notes } = await prepare(p, lead);
  const { data } = await db().from("crm_payments").update({ sent_at: new Date().toISOString(), notes }).eq("id", id).is("sent_at", null).select("id");
  if (!data?.length) return;
  await addActivities([{ lead_id: p.lead_id, kind: "payment", body: `Invoice ${numberOf(p)} sent: ${p.label}, ${money(p.amount_usd)}${p.due_on ? `, due ${p.due_on}` : ""}. ${invoiceUrl(p)}` }]);
  await updateLead(p.lead_id, { next_step: `Check invoice ${numberOf(p)} is paid`, next_step_on: p.due_on ?? todayHere() });
}

/** Emails the invoice (or, once paid, the receipt) in your email look with the PDF attached. */
export async function emailInvoice(id: number, mail: { subject: string; body: string }) {
  const p = await getPayment(id);
  const lead = await getLead(p.lead_id);
  sendable(p, lead);
  if (!lead.email) throw new Error("Add their email address on the lead first.");
  const { notes } = await prepare(p, lead);
  // The PDF shows the notes as they'll be fixed once sent.
  const file = await pdfFor({ ...p, notes }, lead);
  await sendToLead(lead, { subject: mail.subject, body: mail.body, origin: "manual", automatic: false, attachments: [file] });
  if (p.status === "invoiced" && !p.sent_at) await markInvoiceSent(id);
  else await addActivities([{ lead_id: p.lead_id, kind: "payment", body: `${p.status === "paid" ? "Receipt" : "Invoice"} ${numberOf(p)} emailed again.` }]);
}

/* ------------------------------------------------------------ The client's side */

/** The client opened their invoice or receipt. Only the first open is noted. */
export async function invoiceViewed(p: Payment) {
  if (p.viewed_at || !isPublic(p)) return;
  const { data } = await db().from("crm_payments").update({ viewed_at: new Date().toISOString() }).eq("id", p.id).is("viewed_at", null).select("id");
  if (data?.length) await addActivities([{ lead_id: p.lead_id, kind: "visit", body: `Opened invoice ${numberOf(p)}` }]);
}

/** The client pressed "I've paid". You check the money arrived, then mark it paid. */
export async function clientSaysPaid(token: string) {
  const p = await invoiceByToken(token);
  if (!p || !isPublic(p)) throw new Error("This invoice doesn't exist.");
  if (p.status === "paid" || p.client_says_paid_at) return;
  if (p.status !== "invoiced") throw new Error("This invoice was cancelled, so nothing is owed on it.");
  const { data } = await db().from("crm_payments").update({ client_says_paid_at: new Date().toISOString() }).eq("id", p.id).is("client_says_paid_at", null).select("id");
  if (!data?.length) return;
  await addActivities([{ lead_id: p.lead_id, kind: "payment", body: `Says they paid invoice ${numberOf(p)}: ${money(p.amount_usd)}. Check it arrived, then mark it paid.` }]);
  await updateLead(p.lead_id, { next_step: `Check the payment for invoice ${numberOf(p)} arrived, then mark it paid`, next_step_on: todayHere() });
  // A problem with email never loses their click; it's on the lead's timeline either way.
  await tellOwner(p).catch((error) => console.error("The owner wasn't told about an \"I've paid\"", error));
}

async function tellOwner(p: Payment) {
  if (!mailReady()) return;
  const owner = (await getContent()).profile.email;
  if (!owner) return;
  const lead = await getLead(p.lead_id);
  const who = [lead?.name, lead?.business].filter(Boolean).join(", ") || "A client";
  const email = writtenEmail(
    await getLook(),
    `${who} says they paid ${numberOf(p)}`,
    `${who} pressed "I've paid" on invoice ${numberOf(p)} (${p.label}, ${money(p.amount_usd)}).\n\nCheck the money arrived, then mark it paid. They'll get their receipt.\n\n[Open the invoice](${absolute(`/admin/crm/invoices/${p.id}`)})`,
    "",
  );
  await sendMail({ to: owner, subject: email.subject, text: email.text, html: email.html, tags: { kind: "invoice-says-paid" } }, `invoice-says-paid-${p.id}`);
}

/* ------------------------------------------------------------ Paid */

export type PaidResult = { receipt: "sent" | "off" | "no-email" | "mail-off" | "failed"; already: boolean };

/**
 * The money arrived: marks it paid with the day and an optional proof (a screenshot or PDF), then
 * emails the client their receipt in your template's words, with the receipt PDF.
 */
export async function markInvoicePaid(id: number, input: { paidOn: string; proof: File | null; emailReceipt: boolean }): Promise<PaidResult> {
  let proofPath: string | null = null;
  if (input.proof && input.proof.size > 0) {
    const saved = await saveProof(input.proof);
    if ("error" in saved) throw new Error(saved.error);
    proofPath = saved.key;
  }
  let paid: Payment | null;
  try {
    paid = await markPaid(id, input.paidOn, proofPath);
  } catch (error) {
    if (proofPath) await deleteFile(proofPath).catch(() => undefined);
    throw error;
  }
  if (!paid) {
    if (proofPath) await deleteFile(proofPath).catch(() => undefined);
    return { receipt: "off", already: true };
  }
  if (!input.emailReceipt) return { receipt: "off", already: false };
  if (!mailReady()) return { receipt: "mail-off", already: false };
  const lead = await getLead(paid.lead_id);
  if (!lead?.email) return { receipt: "no-email", already: false };
  try {
    const [{ mail }, file] = await Promise.all([invoiceFill(paid, lead), pdfFor(paid, lead)]);
    await sendToLead(lead, { subject: mail.subject, body: mail.body, origin: "system", automatic: false, attachments: [file] });
    await addActivities([{ lead_id: paid.lead_id, kind: "payment", body: `Receipt ${numberOf(paid)} emailed.` }]);
    return { receipt: "sent", already: false };
  } catch (error) {
    // The payment stays recorded; the receipt can be sent again from the invoice's page.
    console.error("The receipt wasn't emailed", error);
    return { receipt: "failed", already: false };
  }
}

/** The proof you attached when marking it paid, for the admin routes only. */
export async function invoiceProof(id: number) {
  const p = await getPayment(id);
  if (!p.proof_path) return null;
  const file = await readFile(p.proof_path);
  if (!file) return null;
  return { file, type: p.proof_path.endsWith(".pdf") ? "application/pdf" : "image/webp", name: `${(p.invoice_no ?? `payment-${p.id}`).toLowerCase()}-proof.${p.proof_path.split(".").pop()}` };
}
