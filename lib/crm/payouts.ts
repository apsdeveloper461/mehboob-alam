import "server-only";
import { randomUUID } from "node:crypto";
import { deleteFile, readFile, type StoredFile } from "@/lib/content/storage";
import { fillDoc, type Values } from "@/lib/documents/fill";
import { payoutValues } from "@/lib/documents/kinds";
import { payoutModel, type Payee } from "@/lib/documents/model";
import { documentPdf, pdfName } from "@/lib/documents/pdf";
import { docBrand, getDetails, getDocTemplates } from "@/lib/documents/store";
import { writtenEmail } from "@/lib/email-look";
import type { PayoutInput } from "@/lib/schemas/people";
import { absolute } from "@/lib/site";
import { supabase } from "@/lib/supabase";
import { saveProof } from "@/lib/uploads";
import { getLook } from "./email";
import { mailReady, sendMail } from "./mail";
import { partLabel, payoutCovers, roleLabel } from "./money";
import { getPerson, PAYOUT_COLUMNS, payoutFromRow, type Payout, type Person } from "./people";
import { personMoney, type PersonShare } from "./sales";

/**
 * Payout receipts: every payout you record gets a number (like PAY-2027-0001, given by the
 * database), a private page at /payout/[token] with a PDF, and an optional proof of payment that
 * only you and they can open. The receipt keeps their balance as it stood when you paid, and what
 * the payout paid for, so it never changes afterwards. The words under it follow your payout
 * receipt template until you change them for one payout.
 */

const db = () => supabase();

function must<T>(result: { data: T; error: { message: string } | null }): T {
  if (result.error) throw new Error(result.error.message);
  return result.data;
}

export const payoutUrl = (p: Pick<Payout, "token">) => absolute(`/payout/${p.token}`);

/** Why no receipt can be emailed to them, or null when it can. */
export const receiptBlock = (person: Pick<Person, "email">) =>
  !mailReady()
    ? "Email isn't set up yet, so no receipt can be emailed. Copy their receipt link from the payout's page instead."
    : !person.email
      ? "Add their email address on their page to email them receipts."
      : null;
const numberOf = (p: Pick<Payout, "receipt_no" | "id">) => p.receipt_no ?? `payout ${p.id}`;

export async function getPayout(id: number): Promise<Payout> {
  const row = must(await db().from("crm_payouts").select(PAYOUT_COLUMNS).eq("id", id).maybeSingle()) as Payout | null;
  if (!row) throw new Error("That payout no longer exists.");
  return payoutFromRow(row);
}

export async function payoutByToken(token: string): Promise<Payout | null> {
  if (!/^[0-9a-f-]{36}$/i.test(token)) return null;
  const row = must(await db().from("crm_payouts").select(PAYOUT_COLUMNS).eq("token", token).maybeSingle()) as Payout | null;
  return row ? payoutFromRow(row) : null;
}

/** How the person shows on their receipt: their job title, or how they work with you. */
export const payeeOf = (person: Pick<Person, "name" | "email" | "role" | "job_title">): Payee => ({ name: person.name, email: person.email, role: person.job_title || roleLabel(person.role) });

/** One of their shares, as a line on the receipt: "Clinic website: brought the client". */
export const coverLabel = (s: Pick<PersonShare, "sale_title" | "part" | "work">) =>
  `${s.sale_title || "A sale"}: ${partLabel(s.part).toLowerCase()}${s.part === "work" && s.work ? ` (${s.work})` : ""}`;

/* ------------------------------------------------------------ The document */

async function prepare(p: Payout, person: Person) {
  const [details, templates] = await Promise.all([getDetails(), getDocTemplates()]);
  const payee = payeeOf(person);
  const values = payoutValues(p, payee, { myName: details.name, link: payoutUrl(p) });
  return { payee, values, templates, note: fillDoc(p.notes ?? templates.payout_note.body, values) };
}

/** The receipt as a document model: its page, the preview and the PDF. */
export async function payoutDoc(p: Payout, person: Person) {
  const ready = await prepare(p, person);
  return payoutModel(p, ready.payee, { note: ready.note });
}

/** The values its email fills with, the email filled in, and its notes as you'd edit them. */
export async function payoutFill(p: Payout, person: Person): Promise<{ values: Values; mail: { subject: string; body: string }; notes: string; payee: Payee }> {
  const ready = await prepare(p, person);
  const template = ready.templates.payout_email;
  return {
    values: ready.values,
    mail: { subject: fillDoc(template.subject, ready.values), body: fillDoc(template.body, ready.values) },
    notes: p.notes ?? ready.templates.payout_note.body,
    payee: ready.payee,
  };
}

export async function payoutPdf(p: Payout, person: Person) {
  const [{ look, details }, model] = await Promise.all([docBrand(), payoutDoc(p, person)]);
  return { filename: pdfName(model), content: await documentPdf(model, look, details) };
}

/* ------------------------------------------------------------ Recording */

export type PayoutResult = { id: number; receiptNo: string | null; receipt: "sent" | "off" | "no-email" | "mail-off" | "failed" };

/**
 * Records a payout with an optional proof, keeping their balance as it stands now and what it pays
 * for (oldest owed first). Then, when asked, emails them the receipt with the proof attached.
 */
export async function recordPayout(personId: number, input: PayoutInput, extra: { proof: File | null; emailReceipt: boolean }): Promise<PayoutResult> {
  const person = await getPerson(personId);
  if (!person) throw new Error("That person no longer exists.");
  if (person.role === "platform") throw new Error("Platforms take their fee themselves; there's nothing to pay out.");
  const { shares, balance } = await personMoney(personId);
  const owed = [...shares].sort((a, b) => a.closed_on.localeCompare(b.closed_on) || a.id - b.id).map((s) => ({ label: coverLabel(s), owed: s.owed }));
  const { covers, ahead } = payoutCovers(owed, balance.paid, input.amount_cents);

  let proofPath: string | null = null;
  if (extra.proof && extra.proof.size > 0) {
    const saved = await saveProof(extra.proof);
    if ("error" in saved) throw new Error(saved.error);
    proofPath = saved.key;
  }
  const { data, error } = await db()
    .from("crm_payouts")
    .insert({
      person_id: personId,
      ...input,
      proof_path: proofPath,
      owed_before_cents: balance.toPay,
      owed_after_cents: Math.max(0, balance.owed - balance.paid - input.amount_cents),
      ahead_cents: ahead,
      covers,
    })
    .select(PAYOUT_COLUMNS)
    .single();
  if (error || !data) {
    if (proofPath) await deleteFile(proofPath).catch(() => undefined);
    throw new Error(error?.message ?? "The payout wasn't saved. Try again.");
  }
  const payout = payoutFromRow(data as unknown as Payout);
  const result = (receipt: PayoutResult["receipt"]): PayoutResult => ({ id: payout.id, receiptNo: payout.receipt_no, receipt });
  if (!extra.emailReceipt) return result("off");
  if (!mailReady()) return result("mail-off");
  if (!person.email) return result("no-email");
  try {
    const { mail } = await payoutFill(payout, person);
    await sendReceipt(payout, person, mail);
    return result("sent");
  } catch (failure) {
    // The payout stays recorded; the receipt can be sent again from its page.
    console.error("The payout receipt wasn't emailed", failure);
    return result("failed");
  }
}

/* ------------------------------------------------------------ Editing and sending */

/** The words on one receipt. Words equal to your template keep following it. */
export async function savePayoutNotes(id: number, notes: string) {
  await getPayout(id);
  const template = (await getDocTemplates()).payout_note.body;
  must(
    await db()
      .from("crm_payouts")
      .update({ notes: notes.trim() === template.trim() ? null : notes })
      .eq("id", id)
      .select("id"),
  );
}

async function bytesOf(file: StoredFile) {
  const chunks: Uint8Array[] = [];
  const reader = file.stream.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
  }
  return Buffer.concat(chunks);
}

/** In your email look, with the receipt PDF and the proof of payment attached. */
async function sendReceipt(p: Payout, person: Person, mail: { subject: string; body: string }) {
  if (!person.email) throw new Error("Add their email address on their page first.");
  const [pdf, proof, look] = await Promise.all([payoutPdf(p, person), payoutProof(p.id), getLook()]);
  const attachments = [pdf];
  if (proof) attachments.push({ filename: proof.name, content: await bytesOf(proof.file) });
  const email = writtenEmail(look, mail.subject, mail.body, "");
  await sendMail({ to: person.email, subject: email.subject, text: email.text, html: email.html, attachments, tags: { kind: "payout-receipt" } }, `payout-receipt-${p.id}-${randomUUID()}`);
  await db().from("crm_payouts").update({ sent_at: new Date().toISOString() }).eq("id", p.id);
}

/** Emails the receipt now, in the words you checked. */
export async function emailPayout(id: number, mail: { subject: string; body: string }) {
  const p = await getPayout(id);
  const person = await getPerson(p.person_id);
  if (!person) throw new Error("That person no longer exists.");
  await sendReceipt(p, person, mail);
}

/** Only if it was recorded by mistake: the payout, its proof and its receipt link go. Its number isn't used again. */
export async function deletePayout(id: number) {
  const p = await getPayout(id);
  must(await db().from("crm_payouts").delete().eq("id", id).select("id"));
  if (p.proof_path) await deleteFile(p.proof_path).catch((error) => console.error("A payout proof wasn't deleted", error));
}

/* ------------------------------------------------------------ Their side */

/** They opened their receipt. Only the first open is noted. */
export async function payoutViewed(p: Payout) {
  if (p.viewed_at) return;
  await db().from("crm_payouts").update({ viewed_at: new Date().toISOString() }).eq("id", p.id).is("viewed_at", null);
}

/** The proof you attached. Served only to you, and to them when signed in to the portal. */
export async function payoutProof(id: number) {
  const p = await getPayout(id);
  if (!p.proof_path) return null;
  const file = await readFile(p.proof_path);
  if (!file) return null;
  return {
    file,
    person_id: p.person_id,
    type: p.proof_path.endsWith(".pdf") ? "application/pdf" : "image/webp",
    name: `${numberOf(p).toLowerCase().replace(/\s+/g, "-")}-proof.${p.proof_path.split(".").pop()}`,
  };
}

/** The proof, for someone signed in to the portal: only for a payout to one of their own accounts. */
export async function portalPayoutProof(id: number, personIds: number[]) {
  const p = await getPayout(id).catch(() => null);
  if (!p || !personIds.includes(p.person_id)) return null;
  return payoutProof(id);
}
