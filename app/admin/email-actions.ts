"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { runAutomation } from "@/lib/crm/automation";
import { getLead } from "@/lib/crm/db";
import {
  addStarterSet,
  cancelEmail,
  deleteSequence,
  deleteTemplate,
  enroll,
  fillValues,
  getEmail,
  getSettings,
  saveSequence,
  saveSettings,
  saveTemplate,
  sendToLead,
  suppress,
  unsuppress,
} from "@/lib/crm/email";
import { fillIn, sequenceSchema } from "@/lib/crm/email-schema";
import { echoValues, formSuccess, parseForm, type FormState } from "@/lib/forms";
import { doNotContactSchema, sendEmailSchema, settingsFormSchema, templateSchema } from "@/lib/schemas/crm";
import { stopSequences } from "@/lib/crm/db";

export type FormResult = FormState;

const refresh = () => revalidatePath("/admin/crm", "layout");
const failed = (error: unknown): FormResult => {
  console.error("CRM email change failed", error);
  return { message: error instanceof Error ? error.message : "Something went wrong. Try again.", stamp: Date.now() };
};
const errorsOf = (issues: z.core.$ZodIssue[]) => {
  const errors: Record<string, string> = {};
  for (const issue of issues) errors[issue.path.join(".") || "form"] ??= issue.message;
  return errors;
};
const idSchema = z.coerce.number().int().positive();

/* ---------------------------------------------------------------- Sending */

export async function sendEmail(leadId: number, _previous: FormResult, form: FormData): Promise<FormResult> {
  await requireAdmin();
  const parsed = parseForm(sendEmailSchema, form, "Check the email.");
  if (!parsed.success) return parsed.state;
  try {
    const lead = await getLead(idSchema.parse(leadId));
    if (!lead) return { message: "That lead no longer exists." };
    const settings = await getSettings();
    const answering = parsed.data.replyTo ? await getEmail(parsed.data.replyTo) : null;
    const filled = fillValues(lead, settings);
    await sendToLead(lead, {
      subject: fillIn(parsed.data.subject, filled),
      body: fillIn(parsed.data.body, filled),
      origin: "manual",
      automatic: false,
      inReplyTo: answering?.lead_id === lead.id ? answering.message_id || undefined : undefined,
    });
  } catch (error) {
    return { ...failed(error), values: echoValues(form) };
  }
  refresh();
  return formSuccess("Sent.");
}

export async function discardEmail(id: number) {
  await requireAdmin();
  await cancelEmail(idSchema.parse(id));
  refresh();
}

/* -------------------------------------------------------------- Sequences */

export async function startSequence(leadId: number, sequenceId: number): Promise<{ error?: string }> {
  await requireAdmin();
  try {
    const lead = await getLead(idSchema.parse(leadId));
    if (!lead) return { error: "That lead no longer exists." };
    await enroll(lead, idSchema.parse(sequenceId));
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Couldn't start it." };
  }
  refresh();
  return {};
}

export async function stopSequence(leadId: number) {
  await requireAdmin();
  await stopSequences(idSchema.parse(leadId), "Stopped by hand");
  refresh();
}

export async function saveSequenceAction(id: number | null, input: unknown): Promise<FormResult & { id?: number }> {
  await requireAdmin();
  const parsed = sequenceSchema.safeParse(input);
  if (!parsed.success) return { message: parsed.error.issues[0].message, errors: errorsOf(parsed.error.issues), stamp: Date.now() };
  try {
    const saved = await saveSequence(id === null ? null : idSchema.parse(id), parsed.data);
    refresh();
    return { ok: true, message: "Saved.", id: saved, stamp: Date.now() };
  } catch (error) {
    return failed(error);
  }
}

export async function removeSequence(id: number) {
  await requireAdmin();
  await deleteSequence(idSchema.parse(id));
  refresh();
}

/* -------------------------------------------------------------- Templates */

export async function saveTemplateAction(id: number | null, _previous: FormResult, form: FormData): Promise<FormResult> {
  await requireAdmin();
  const parsed = parseForm(templateSchema, form);
  if (!parsed.success) return parsed.state;
  try {
    await saveTemplate(id === null ? null : idSchema.parse(id), parsed.data);
  } catch (error) {
    return { ...failed(error), values: echoValues(form) };
  }
  refresh();
  return formSuccess("Saved.");
}

export async function removeTemplate(id: number): Promise<{ error?: string }> {
  await requireAdmin();
  try {
    await deleteTemplate(idSchema.parse(id));
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Couldn't delete it." };
  }
  refresh();
  return {};
}

/* ----------------------------------------------------- Settings and lists */

export async function saveSettingsAction(_previous: FormResult, form: FormData): Promise<FormResult> {
  await requireAdmin();
  const parsed = parseForm(settingsFormSchema, form);
  if (!parsed.success) return parsed.state;
  try {
    await saveSettings(parsed.data);
  } catch (error) {
    return { ...failed(error), values: echoValues(form) };
  }
  refresh();
  return formSuccess("Saved.");
}

export async function addToDoNotContact(_previous: FormResult, form: FormData): Promise<FormResult> {
  await requireAdmin();
  const parsed = parseForm(doNotContactSchema, form);
  if (!parsed.success) return parsed.state;
  try {
    await suppress(parsed.data.email, "manual", parsed.data.note);
  } catch (error) {
    return { ...failed(error), values: echoValues(form) };
  }
  refresh();
  return formSuccess("Added.");
}

export async function removeFromDoNotContact(email: string) {
  await requireAdmin();
  await unsuppress(z.email().parse(email));
  refresh();
}

/** Runs the hourly pass now, for testing or to clear a waiting queue. */
export async function runNow(): Promise<{ summary: string }> {
  await requireAdmin();
  const r = await runAutomation();
  refresh();
  const parts = [`${r.sent} sent`, `${r.tasks} tasks set`, `${r.waiting} waiting for sending hours`, `${r.stopped} stopped`, `${r.rules + r.jobs} rules applied`];
  return { summary: `${parts.join(", ")}.${r.errors.length ? ` Problems: ${r.errors.join("; ")}` : ""}` };
}

export async function addStarter(): Promise<{ error?: string }> {
  await requireAdmin();
  try {
    await addStarterSet();
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Couldn't add them." };
  }
  refresh();
  return {};
}
