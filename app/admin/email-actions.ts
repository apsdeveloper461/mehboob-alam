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
  getLook,
  getSettings,
  saveLook,
  saveSequence,
  saveSettings,
  saveTemplate,
  sendToLead,
  suppress,
  unsuppress,
} from "@/lib/crm/email";
import { fillIn, SAMPLE_VALUES, sequenceSchema } from "@/lib/crm/email-schema";
import { echoValues, formSuccess, parseForm, type FormState } from "@/lib/forms";
import { doNotContactSchema, sendEmailSchema, settingsFormSchema, templateSchema } from "@/lib/schemas/crm";
import { stopSequences } from "@/lib/crm/db";
import { mailReady, sendMail } from "@/lib/crm/mail";
import { getContent } from "@/lib/content";
import { lookSchema, writtenEmail, type Look } from "@/lib/email-look";
import { sampleEmails } from "@/lib/emails";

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

/* ------------------------------------------------------------ Email look */

export async function saveLookAction(input: unknown): Promise<{ ok: boolean; message: string; errors?: Record<string, string> }> {
  await requireAdmin();
  const parsed = lookSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Check the highlighted fields.", errors: errorsOf(parsed.error.issues) };
  try {
    await saveLook(parsed.data);
  } catch (error) {
    return { ok: false, message: failed(error).message ?? "Couldn't save." };
  }
  revalidatePath("/admin/emails");
  revalidatePath("/admin/crm", "layout");
  return { ok: true, message: "Saved. Every email uses this look from now on." };
}

const testSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("sample"), id: z.string().max(40) }),
  z.object({ kind: z.literal("written"), subject: z.string().trim().min(1, "Add a subject.").max(200), body: z.string().trim().min(1, "Write the email.").max(10000) }),
]);

/** Sends one email, exactly as previewed, to your own address (Profile → email). */
export async function sendTestEmail(input: unknown, lookInput?: unknown): Promise<{ ok: boolean; message: string }> {
  await requireAdmin();
  if (!mailReady()) return { ok: false, message: "Sending is off until Resend is set up (run npm run admin:email)." };
  const parsed = testSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Check the email." };
  const to = (await getContent()).profile.email;
  if (!to) return { ok: false, message: "Add your email in Profile first; tests go there." };
  let look: Look;
  try {
    look = lookInput === undefined ? await getLook() : lookSchema.parse(lookInput);
  } catch {
    return { ok: false, message: "Fix the look's fields first." };
  }
  const email =
    parsed.data.kind === "sample"
      ? sampleEmails(look).find((e) => e.id === (parsed.data as { id: string }).id)?.email
      : writtenEmail(look, fillIn(parsed.data.subject, SAMPLE_VALUES), fillIn(parsed.data.body, SAMPLE_VALUES), "--\nThis is a test from your admin. Real emails end with your address and an unsubscribe link.");
  if (!email) return { ok: false, message: "That email doesn't exist." };
  try {
    await sendMail({ to, subject: `[Test] ${email.subject}`, text: email.text, html: email.html, tags: { kind: "test" } }, `test-${Date.now()}`);
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : "Sending failed." };
  }
  return { ok: true, message: `Test sent to ${to}.` };
}
