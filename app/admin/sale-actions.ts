"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import {
  addPayment,
  cancelPayment,
  createProposal,
  invoicePayment,
  markDelivered,
  markPaid,
  markProposalSent,
  paymentSchema,
  proposalSchema,
  saveProposal,
  withdrawProposal,
  writeProposalWithAgent,
} from "@/lib/crm/after-sale";
import "@/lib/crm/automation";
import type { FormResult } from "./email-actions";

const refresh = () => revalidatePath("/admin/crm", "layout");
const idSchema = z.coerce.number().int().positive();
const failed = (error: unknown): FormResult => {
  console.error("CRM sale action failed", error);
  return { message: error instanceof Error ? error.message : "Something went wrong. Try again.", stamp: Date.now() };
};
async function run(work: () => Promise<unknown>, message: string): Promise<FormResult> {
  await requireAdmin();
  try {
    await work();
  } catch (error) {
    return failed(error);
  }
  refresh();
  return { ok: true, message, stamp: Date.now() };
}

export async function newProposal(leadId: number, _previous: FormResult, form: FormData) {
  return run(() => createProposal(idSchema.parse(leadId), String(form.get("package") ?? "")), "Draft ready below.");
}

export async function saveProposalAction(id: number, _previous: FormResult, form: FormData): Promise<FormResult> {
  await requireAdmin();
  const parsed = proposalSchema.safeParse({
    title: form.get("title"),
    intro: form.get("intro") ?? "",
    scope: String(form.get("scope") ?? "")
      .split("\n")
      .map((l) => l.replace(/^[-*•]\s*/, "").trim())
      .filter(Boolean),
    price_usd: form.get("price_usd"),
    timeline: form.get("timeline") ?? "",
    payment_plan: form.get("payment_plan"),
    valid_until: form.get("valid_until") ?? "",
  });
  if (!parsed.success) return { message: parsed.error.issues[0].message, stamp: Date.now() };
  return run(() => saveProposal(idSchema.parse(id), parsed.data), "Saved.");
}

export const proposalWithAgent = async (id: number) => run(() => writeProposalWithAgent(idSchema.parse(id)), "Rewritten. Check it before sending.");
export const sendProposal = async (id: number) => run(() => markProposalSent(idSchema.parse(id)), "Marked as sent. Email the link to them.");
export const withdrawProposalAction = async (id: number) => run(() => withdrawProposal(idSchema.parse(id)), "Withdrawn. The link no longer opens.");

export async function addPaymentAction(leadId: number, _previous: FormResult, form: FormData): Promise<FormResult> {
  await requireAdmin();
  const parsed = paymentSchema.safeParse({ label: form.get("label"), amount_usd: form.get("amount_usd"), due_on: form.get("due_on") ?? "", status: form.get("status") });
  if (!parsed.success) return { message: parsed.error.issues[0].message, stamp: Date.now() };
  return run(() => addPayment(idSchema.parse(leadId), parsed.data), "Added.");
}

export const paidAction = async (id: number) => run(() => markPaid(idSchema.parse(id)), "Marked paid.");
export const invoiceAction = async (id: number) => run(() => invoicePayment(idSchema.parse(id)), "Invoiced, due in 3 days.");
export const cancelPaymentAction = async (id: number) => run(() => cancelPayment(idSchema.parse(id)), "Cancelled.");

export async function deliveredAction(leadId: number, _previous: FormResult, form: FormData): Promise<FormResult> {
  const on = z.iso.date().safeParse(form.get("on"));
  if (!on.success) return { message: "Pick the launch date.", stamp: Date.now() };
  return run(() => markDelivered(idSchema.parse(leadId), on.data), "Done. The follow-ups are planned.");
}
