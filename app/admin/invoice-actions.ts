"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { cancelPayment, invoicePayment } from "@/lib/crm/after-sale";
import "@/lib/crm/automation";
import { emailInvoice, markInvoicePaid, markInvoiceSent, saveInvoice, type PaidResult } from "@/lib/crm/invoices";
import { afterPaid } from "@/lib/crm/journey-steps";
import { formatDay } from "@/lib/crm/schema";
import { formError, parseForm, type FormState } from "@/lib/forms";
import { documentEmailSchema, invoiceSchema, markPaidSchema } from "@/lib/schemas/crm";

/** Invoices: edit, send, mark paid with an optional proof and the receipt email, or cancel. */

type Result = { ok: boolean; message: string; errors?: Record<string, string> };

const idSchema = z.coerce.number().int().positive();
const refresh = () => revalidatePath("/admin/crm", "layout");

const errorsOf = (issues: z.core.$ZodIssue[]) => {
  const errors: Record<string, string> = {};
  for (const issue of issues) errors[String(issue.path[0] ?? "form")] ??= issue.message;
  return errors;
};

async function run(work: () => Promise<string | void>, message: string): Promise<Result> {
  await requireAdmin();
  let said: string | void;
  try {
    said = await work();
  } catch (error) {
    console.error("Invoice action failed", error);
    return { ok: false, message: error instanceof Error ? error.message : "Something went wrong. Try again." };
  }
  refresh();
  return { ok: true, message: said || message };
}

export async function saveInvoiceAction(id: number, input: Record<string, string>): Promise<Result> {
  await requireAdmin();
  const parsed = invoiceSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Check the highlighted fields.", errors: errorsOf(parsed.error.issues) };
  return run(() => saveInvoice(idSchema.parse(id), parsed.data), "Saved.");
}

/** A planned part becomes an invoice: its number and due date come now. */
export const makeInvoiceAction = async (id: number) =>
  run(async () => {
    const due = await invoicePayment(idSchema.parse(id));
    return `It's an invoice now, due ${formatDay(due)}. Check it, then send it.`;
  }, "It's an invoice now.");

export const markInvoiceSentAction = async (id: number) => run(() => markInvoiceSent(idSchema.parse(id)), "Marked as sent. Copy their link into your email so they can see how to pay.");
export const cancelInvoiceAction = async (id: number) => run(() => cancelPayment(idSchema.parse(id)), "Cancelled. Their page says nothing is owed on it.");

export async function emailInvoiceAction(id: number, input: unknown): Promise<Result> {
  await requireAdmin();
  const parsed = documentEmailSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0].message, errors: errorsOf(parsed.error.issues) };
  return run(() => emailInvoice(idSchema.parse(id), parsed.data), "Sent, with the PDF attached.");
}

const RECEIPT: Record<PaidResult["receipt"], string> = {
  sent: "Marked paid. Their receipt is on its way by email.",
  off: "Marked paid. No receipt was emailed; you can send it from the invoice.",
  "no-email": "Marked paid. The lead has no email address, so no receipt went out.",
  "mail-off": "Marked paid. Email isn't set up yet, so no receipt went out; their page is their receipt now.",
  failed: "Marked paid, but the receipt email didn't go out. Send it again from the invoice.",
};

/** The money arrived: the day, an optional proof file, and whether to email their receipt. */
export async function markInvoicePaidAction(id: number, _previous: FormState, form: FormData): Promise<FormState> {
  await requireAdmin();
  const parsed = parseForm(markPaidSchema, form);
  if (!parsed.success) return parsed.state;
  const file = form.get("proof");
  try {
    const result = await markInvoicePaid(idSchema.parse(id), { paidOn: parsed.data.paid_on, proof: file instanceof File ? file : null, emailReceipt: parsed.data.email_receipt });
    // The first payment tells the team to start; the last one closes the money side.
    if (!result.already) await afterPaid(id).catch((error) => console.error("The step after a payment failed", error));
    refresh();
    return { ok: true, message: result.already ? "It was marked paid already." : RECEIPT[result.receipt], stamp: Date.now() };
  } catch (error) {
    console.error("Marking an invoice paid failed", error);
    return formError(error instanceof Error ? error.message : "Something went wrong. Try again.", form);
  }
}
