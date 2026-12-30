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
import { fillIn, sequenceSchema, settingsSchema, templateSchema } from "@/lib/crm/email-schema";
import { stopSequences } from "@/lib/crm/db";

export type FormResult = { ok?: boolean; message?: string; errors?: Record<string, string>; stamp?: number; values?: Record<string, string> };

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
const fields = (form: FormData) => Object.fromEntries([...form.entries()].filter(([, v]) => typeof v === "string")) as Record<string, string>;

/* ---------------------------------------------------------------- Sending */

export async function sendEmail(leadId: number, _previous: FormResult, form: FormData): Promise<FormResult> {
  await requireAdmin();
  const values = fields(form);
  const parsed = z
    .object({
      subject: z.string().trim().min(1, "Add a subject.").max(200),
      body: z.string().trim().min(1, "Write the email.").max(10000),
      replyTo: z.union([z.literal(""), idSchema]).optional(),
    })
    .safeParse(values);
  if (!parsed.success) return { message: "Check the email.", errors: errorsOf(parsed.error.issues), values, stamp: Date.now() };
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
    return { ...failed(error), values };
  }
  refresh();
  return { ok: true, message: "Sent.", stamp: Date.now() };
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
  const values = fields(form);
  const parsed = templateSchema.safeParse(values);
  if (!parsed.success) return { message: "Check the highlighted fields.", errors: errorsOf(parsed.error.issues), values, stamp: Date.now() };
  try {
    await saveTemplate(id === null ? null : idSchema.parse(id), parsed.data);
  } catch (error) {
    return { ...failed(error), values };
  }
  refresh();
  return { ok: true, message: "Saved.", stamp: Date.now() };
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
  const values = fields(form);
  const parsed = settingsSchema.safeParse({ ...values, weekdaysOnly: form.get("weekdaysOnly") === "on", sequenceApproval: form.get("sequenceApproval") === "on", welcomeTemplateId: values.welcomeTemplateId || null });
  if (!parsed.success) return { message: "Check the highlighted fields.", errors: errorsOf(parsed.error.issues), values, stamp: Date.now() };
  try {
    await saveSettings(parsed.data);
  } catch (error) {
    return { ...failed(error), values };
  }
  refresh();
  return { ok: true, message: "Saved.", stamp: Date.now() };
}

export async function addToDoNotContact(_previous: FormResult, form: FormData): Promise<FormResult> {
  await requireAdmin();
  const parsed = z.object({ email: z.email("That email doesn't look right."), note: z.string().trim().max(300) }).safeParse({ email: String(form.get("email") ?? "").trim(), note: form.get("note") ?? "" });
  if (!parsed.success) return { message: parsed.error.issues[0].message, stamp: Date.now() };
  try {
    await suppress(parsed.data.email, "manual", parsed.data.note);
  } catch (error) {
    return failed(error);
  }
  refresh();
  return { ok: true, message: "Added.", stamp: Date.now() };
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
