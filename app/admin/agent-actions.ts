"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { agentSettingsSchema, draftEmail, morningBrief, prepareCall, researchLead } from "@/lib/crm/agents";
import "@/lib/crm/automation";
import { approveDraft, rejectDraft, setFlag } from "@/lib/crm/email";
import { importLeads, type ImportReport } from "@/lib/crm/import";
import { SOURCE_KEYS } from "@/lib/crm/schema";
import type { FormResult } from "./email-actions";

const refresh = () => revalidatePath("/admin/crm", "layout");
const failed = (error: unknown): FormResult => {
  console.error("CRM agent action failed", error);
  return { message: error instanceof Error ? error.message : "Something went wrong. Try again.", stamp: Date.now() };
};
const idSchema = z.coerce.number().int().positive();

export async function researchAction(leadId: number): Promise<FormResult> {
  await requireAdmin();
  try {
    const lead = await researchLead(idSchema.parse(leadId));
    refresh();
    return { ok: true, message: `Done. Fit ${lead.fit_score ?? "?"}/100.`, stamp: Date.now() };
  } catch (error) {
    return failed(error);
  }
}

export async function draftAction(leadId: number, _previous: FormResult, form: FormData): Promise<FormResult> {
  await requireAdmin();
  const purpose = z.string().trim().min(3, "Say what the email is for.").max(500).safeParse(form.get("purpose"));
  if (!purpose.success) return { message: purpose.error.issues[0].message, stamp: Date.now() };
  try {
    await draftEmail(idSchema.parse(leadId), purpose.data);
    refresh();
    return { ok: true, message: "Draft ready in the inbox.", stamp: Date.now() };
  } catch (error) {
    return failed(error);
  }
}

export async function briefAction(leadId: number): Promise<FormResult> {
  await requireAdmin();
  try {
    await prepareCall(idSchema.parse(leadId));
    refresh();
    return { ok: true, message: "Brief ready.", stamp: Date.now() };
  } catch (error) {
    return failed(error);
  }
}

export async function approveAction(id: number, _previous: FormResult, form: FormData): Promise<FormResult> {
  await requireAdmin();
  const parsed = z.object({ subject: z.string().trim().min(1, "Add a subject.").max(300), body: z.string().trim().min(1, "The email is empty.").max(50000) }).safeParse({ subject: form.get("subject"), body: form.get("body") });
  if (!parsed.success) return { message: parsed.error.issues[0].message, stamp: Date.now() };
  try {
    await approveDraft(idSchema.parse(id), parsed.data);
    refresh();
    return { ok: true, message: "Sent.", stamp: Date.now() };
  } catch (error) {
    return failed(error);
  }
}

export async function rejectAction(id: number): Promise<FormResult> {
  await requireAdmin();
  try {
    await rejectDraft(idSchema.parse(id));
    refresh();
    return { ok: true, message: "Removed.", stamp: Date.now() };
  } catch (error) {
    return failed(error);
  }
}

export async function saveAgentSettingsAction(_previous: FormResult, form: FormData): Promise<FormResult> {
  await requireAdmin();
  const on = (name: string) => form.get(name) === "on";
  const parsed = agentSettingsSchema.safeParse({ autoResearch: on("autoResearch"), callBriefs: on("callBriefs"), replyAgent: on("replyAgent"), morningBrief: on("morningBrief"), briefTo: String(form.get("briefTo") ?? "").trim() });
  if (!parsed.success) return { message: parsed.error.issues[0].message, stamp: Date.now() };
  try {
    await setFlag("agents", parsed.data);
  } catch (error) {
    return failed(error);
  }
  refresh();
  return { ok: true, message: "Saved.", stamp: Date.now() };
}

export async function sendBriefNow(): Promise<FormResult> {
  await requireAdmin();
  try {
    await morningBrief(new Date(), true);
    return { ok: true, message: "Sent. Check your inbox.", stamp: Date.now() };
  } catch (error) {
    return failed(error);
  }
}

export type ImportResult = FormResult & { report?: ImportReport };

export async function importAction(_previous: ImportResult, form: FormData): Promise<ImportResult> {
  await requireAdmin();
  const file = form.get("file");
  const pasted = String(form.get("pasted") ?? "");
  const source = z.enum(SOURCE_KEYS).catch("other").parse(form.get("source"));
  const kind = z.string().trim().max(100).catch("").parse(form.get("kind"));
  let csv = pasted.trim();
  if (file instanceof File && file.size > 0) {
    if (file.size > 2_000_000) return { message: "Keep the file under 2 MB.", stamp: Date.now() };
    csv = await file.text();
  }
  if (!csv) return { message: "Choose a CSV file or paste the rows.", stamp: Date.now() };
  try {
    const report = await importLeads(csv, { source, kind });
    refresh();
    return { ok: true, message: `Added ${report.added} of ${report.total}.`, report, stamp: Date.now() };
  } catch (error) {
    return failed(error);
  }
}
