"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { PAID_ROLES, type PaidRole } from "@/lib/crm/money";
import { deletePayout, emailPayout, recordPayout, savePayoutNotes, type PayoutResult } from "@/lib/crm/payouts";
import { addShare, deletePerson, deleteShare, refreshShareRule, savePerson, savePersonRule, saveRoleRule, setShareStatus, updateShare } from "@/lib/crm/people";
import { echoValues, parseForm } from "@/lib/forms";
import { documentEmailSchema } from "@/lib/schemas/crm";
import { addShareSchema, payoutNotesSchema, personRuleSchema, personSchema, recordPayoutSchema, roleRuleSchema, shareSchema } from "@/lib/schemas/people";
import type { FormResult } from "./email-actions";

const refresh = () => revalidatePath("/admin/crm", "layout");
const idSchema = z.coerce.number().int().positive();

/** Runs one change. With the form, what was typed comes back if it fails, so no edit is lost. */
async function run(work: () => Promise<unknown>, message: string, form?: FormData): Promise<FormResult> {
  await requireAdmin();
  try {
    await work();
  } catch (error) {
    console.error("People change failed", error);
    return { ok: false, message: error instanceof Error ? error.message : "Something went wrong. Try again.", values: form ? echoValues(form) : undefined, stamp: Date.now() };
  }
  refresh();
  return { ok: true, message, stamp: Date.now() };
}

/* ---------------------------------------------------------------- People */

/** Adds a person and opens their page, or saves one. */
export async function savePersonAction(id: number | null, _previous: FormResult, form: FormData): Promise<FormResult> {
  await requireAdmin();
  const parsed = parseForm(personSchema, form);
  if (!parsed.success) return parsed.state;
  if (id !== null) return run(() => savePerson(idSchema.parse(id), parsed.data), "Saved.", form);
  let created: number;
  try {
    created = await savePerson(null, parsed.data);
  } catch (error) {
    console.error("Could not add the person", error);
    return { ok: false, message: error instanceof Error ? error.message : "Something went wrong. Try again.", values: echoValues(form), stamp: Date.now() };
  }
  refresh();
  redirect(`/admin/crm/people/${created}`);
}

export async function deletePersonAction(id: number): Promise<FormResult> {
  const result = await run(() => deletePerson(idSchema.parse(id)), "Deleted.");
  if (!result.ok) return result;
  redirect("/admin/crm/people");
}

export async function savePersonRuleAction(id: number, _previous: FormResult, form: FormData): Promise<FormResult> {
  await requireAdmin();
  const parsed = parseForm(personRuleSchema, form);
  if (!parsed.success) return parsed.state;
  return run(() => savePersonRule(idSchema.parse(id), parsed.data.rule), "Pay rule saved. New sales use it; past sales keep theirs.", form);
}

export async function saveRoleRuleAction(role: PaidRole, _previous: FormResult, form: FormData): Promise<FormResult> {
  await requireAdmin();
  const parsed = parseForm(roleRuleSchema, form);
  if (!parsed.success) return parsed.state;
  const which = z.enum(PAID_ROLES as [PaidRole, ...PaidRole[]]).parse(role);
  return run(() => saveRoleRule(which, parsed.data.rule, parsed.data.owed_when), "Saved. New sales use it; past sales keep theirs.", form);
}

/* ---------------------------------------------------------------- Shares */

export async function addShareAction(saleId: number, _previous: FormResult, form: FormData): Promise<FormResult> {
  await requireAdmin();
  const parsed = parseForm(addShareSchema, form);
  if (!parsed.success) return parsed.state;
  return run(() => addShare(idSchema.parse(saleId), parsed.data), "Added to the sale.", form);
}

export async function saveShareAction(id: number, _previous: FormResult, form: FormData): Promise<FormResult> {
  await requireAdmin();
  const parsed = parseForm(shareSchema, form);
  if (!parsed.success) return parsed.state;
  return run(() => updateShare(idSchema.parse(id), parsed.data), "Saved.", form);
}

export const deleteShareAction = async (id: number) => run(() => deleteShare(idSchema.parse(id)), "Removed from the sale.");

const statusSchema = z.enum(["todo", "in_progress", "delivered"]);
export const setWorkStatusAction = async (id: number, status: string) =>
  run(() => setShareStatus(idSchema.parse(id), statusSchema.parse(status)), status === "delivered" ? "Marked as delivered. Their pay is owed now." : "Saved.");

export const refreshShareRuleAction = async (id: number) => run(() => refreshShareRule(idSchema.parse(id)), "Now uses their current pay rule.");

/* --------------------------------------------------------------- Payouts */

const RECEIPT: Record<PayoutResult["receipt"], string> = {
  sent: "Their receipt is on its way by email.",
  off: "No receipt was emailed; you can send it from the payout's page.",
  "no-email": "They have no email address, so no receipt went out. Copy their receipt link from the payout's page.",
  "mail-off": "Email isn't set up yet, so no receipt went out. Copy their receipt link from the payout's page.",
  failed: "The receipt email didn't go out. Send it again from the payout's page.",
};

/** Records a payout: the money, an optional proof file, and whether to email them the receipt. */
export async function addPayoutAction(personId: number, _previous: FormResult, form: FormData): Promise<FormResult> {
  await requireAdmin();
  const parsed = parseForm(recordPayoutSchema, form);
  if (!parsed.success) return parsed.state;
  const { email_receipt, ...payout } = parsed.data;
  const file = form.get("proof");
  try {
    const result = await recordPayout(idSchema.parse(personId), payout, { proof: file instanceof File ? file : null, emailReceipt: email_receipt });
    refresh();
    return { ok: true, message: `Payout recorded${result.receiptNo ? ` as ${result.receiptNo}` : ""}. ${RECEIPT[result.receipt]}`, stamp: Date.now() };
  } catch (error) {
    console.error("Recording a payout failed", error);
    return { ok: false, message: error instanceof Error ? error.message : "Something went wrong. Try again.", values: echoValues(form), stamp: Date.now() };
  }
}

export const deletePayoutAction = async (id: number) => run(() => deletePayout(idSchema.parse(id)), "Payout removed.");

type Result = { ok: boolean; message: string; errors?: Record<string, string> };

async function attempt(work: () => Promise<unknown>, message: string): Promise<Result> {
  await requireAdmin();
  try {
    await work();
  } catch (error) {
    console.error("Payout receipt change failed", error);
    return { ok: false, message: error instanceof Error ? error.message : "Something went wrong. Try again." };
  }
  refresh();
  return { ok: true, message };
}

export async function savePayoutNotesAction(id: number, input: unknown): Promise<Result> {
  const parsed = payoutNotesSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0].message, errors: { notes: parsed.error.issues[0].message } };
  return attempt(() => savePayoutNotes(idSchema.parse(id), parsed.data.notes), "Saved.");
}

export async function emailPayoutAction(id: number, input: unknown): Promise<Result> {
  const parsed = documentEmailSchema.safeParse(input);
  if (!parsed.success) {
    const errors: Record<string, string> = {};
    for (const issue of parsed.error.issues) errors[String(issue.path[0] ?? "form")] ??= issue.message;
    return { ok: false, message: parsed.error.issues[0].message, errors };
  }
  return attempt(() => emailPayout(idSchema.parse(id), parsed.data), "Sent, with the receipt PDF attached.");
}
