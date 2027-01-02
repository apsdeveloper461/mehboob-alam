"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import {
  addPayment,
  cancelPayment,
  createProposal,
  invoicePayment,
  markProposalSent,
  saveProposal,
  withdrawProposal,
  writeProposalWithAgent,
} from "@/lib/crm/after-sale";
import "@/lib/crm/automation";
import { deliver } from "@/lib/crm/journey-steps";
import { formatDay } from "@/lib/crm/schema";
import { echoValues, parseForm } from "@/lib/forms";
import { deliveredSchema, newProposalSchema, paymentSchema, proposalFormSchema } from "@/lib/schemas/crm";
import type { FormResult } from "./email-actions";

const refresh = () => revalidatePath("/admin/crm", "layout");
const idSchema = z.coerce.number().int().positive();
const failed = (error: unknown): FormResult => {
  console.error("CRM sale action failed", error);
  return { message: error instanceof Error ? error.message : "Something went wrong. Try again.", stamp: Date.now() };
};
/** Runs one change. With the form, what was typed comes back if it fails, so no edit is lost. */
async function run(work: () => Promise<unknown>, message: string, form?: FormData): Promise<FormResult> {
  await requireAdmin();
  try {
    await work();
  } catch (error) {
    return { ...failed(error), values: form ? echoValues(form) : undefined };
  }
  refresh();
  return { ok: true, message, stamp: Date.now() };
}

/** Writes a draft from your templates and opens it in the proposal editor. */
export async function newProposal(leadId: number, _previous: FormResult, form: FormData): Promise<FormResult> {
  await requireAdmin();
  const parsed = parseForm(newProposalSchema, form);
  if (!parsed.success) return parsed.state;
  let id: number;
  try {
    id = await createProposal(idSchema.parse(leadId), parsed.data.package);
  } catch (error) {
    return { ...failed(error), values: echoValues(form) };
  }
  refresh();
  redirect(`/admin/crm/proposals/${id}`);
}

export async function saveProposalAction(id: number, _previous: FormResult, form: FormData): Promise<FormResult> {
  await requireAdmin();
  const parsed = parseForm(proposalFormSchema, form);
  if (!parsed.success) return parsed.state;
  return run(() => saveProposal(idSchema.parse(id), parsed.data), "Saved.", form);
}

export const proposalWithAgent = async (id: number) => run(() => writeProposalWithAgent(idSchema.parse(id)), "Rewritten. Check it before sending.");
export const sendProposal = async (id: number) => run(() => markProposalSent(idSchema.parse(id)), "Marked as sent. Email the link to them.");
export const withdrawProposalAction = async (id: number) => run(() => withdrawProposal(idSchema.parse(id)), "Withdrawn. The link no longer opens.");

export async function addPaymentAction(leadId: number, _previous: FormResult, form: FormData): Promise<FormResult> {
  await requireAdmin();
  const parsed = parseForm(paymentSchema, form);
  if (!parsed.success) return parsed.state;
  return run(() => addPayment(idSchema.parse(leadId), parsed.data), "Added.", form);
}

/** A planned part becomes an invoice, due in your days to pay. Marking one paid is in invoice-actions.ts. */
export async function invoiceAction(id: number): Promise<FormResult> {
  let due = "";
  const result = await run(async () => {
    due = await invoicePayment(idSchema.parse(id));
  }, "Invoiced.");
  return result.ok ? { ...result, message: `Invoiced, due ${formatDay(due)}. Send it from its page.` } : result;
}
export const cancelPaymentAction = async (id: number) => run(() => cancelPayment(idSchema.parse(id)), "Cancelled.");

export async function deliveredAction(leadId: number, _previous: FormResult, form: FormData): Promise<FormResult> {
  await requireAdmin();
  const parsed = parseForm(deliveredSchema, form);
  if (!parsed.success) return parsed.state;
  return run(() => deliver(idSchema.parse(leadId), parsed.data.on), "Marked delivered. The history shows what was invoiced and sent.", form);
}
