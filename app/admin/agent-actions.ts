"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { agentSettingsSchema, draftEmail, morningBrief, prepareCall, researchLead } from "@/lib/crm/agents";
import "@/lib/crm/automation";
import { approveDraft, rejectDraft, setFlag } from "@/lib/crm/email";
import { importLeads, type ImportReport } from "@/lib/crm/import";
import { echoValues, parseForm } from "@/lib/forms";
import { agentSettingsFormSchema, approveDraftSchema, draftRequestSchema, importSchema } from "@/lib/schemas/crm";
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
  const parsed = parseForm(draftRequestSchema, form);
  if (!parsed.success) return parsed.state;
  try {
    await draftEmail(idSchema.parse(leadId), parsed.data.purpose);
    refresh();
    return { ok: true, message: "Draft ready under Approve emails.", stamp: Date.now() };
  } catch (error) {
    return { ...failed(error), values: echoValues(form) };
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
  const parsed = parseForm(approveDraftSchema, form);
  if (!parsed.success) return parsed.state;
  try {
    await approveDraft(idSchema.parse(id), parsed.data);
    refresh();
    return { ok: true, message: "Sent.", stamp: Date.now() };
  } catch (error) {
    return { ...failed(error), values: echoValues(form) };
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
  const parsed = parseForm(agentSettingsFormSchema, form);
  if (!parsed.success) return parsed.state;
  try {
    await setFlag("agents", agentSettingsSchema.parse(parsed.data));
  } catch (error) {
    return { ...failed(error), values: echoValues(form) };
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
  const parsed = parseForm(importSchema, form);
  if (!parsed.success) return parsed.state;
  const { file, pasted, source, kind } = parsed.data;
  const csv = file instanceof File && file.size > 0 ? await file.text() : pasted.trim();
  try {
    const report = await importLeads(csv, { source, kind });
    refresh();
    return { ok: true, message: `Added ${report.added} of ${report.total}.`, report, stamp: Date.now() };
  } catch (error) {
    return { ...failed(error), values: echoValues(form) };
  }
}
