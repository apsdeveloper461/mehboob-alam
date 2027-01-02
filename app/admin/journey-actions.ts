"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import "@/lib/crm/automation";
import { attentionEmail, saveJourneySettings } from "@/lib/crm/journey-steps";
import { echoValues, parseForm } from "@/lib/forms";
import { journeySettingsFormSchema } from "@/lib/schemas/crm";
import type { FormResult } from "./email-actions";

const failed = (error: unknown): FormResult => {
  console.error("A journey change failed", error);
  return { ok: false, message: error instanceof Error ? error.message : "Something went wrong. Try again.", stamp: Date.now() };
};

/** The switches for the steps that run on their own, and where the daily email goes. */
export async function saveJourneySettingsAction(_previous: FormResult, form: FormData): Promise<FormResult> {
  await requireAdmin();
  const parsed = parseForm(journeySettingsFormSchema, form);
  if (!parsed.success) return parsed.state;
  try {
    await saveJourneySettings(parsed.data);
  } catch (error) {
    return { ...failed(error), values: echoValues(form) };
  }
  revalidatePath("/admin", "layout");
  return { ok: true, message: "Saved.", stamp: Date.now() };
}

/** Sends the "Needs attention" email now, even when nothing is on it, to check it arrives. */
export async function sendAttentionNow(): Promise<FormResult> {
  await requireAdmin();
  try {
    await attentionEmail(new Date(), true);
    return { ok: true, message: "Sent. Check your inbox.", stamp: Date.now() };
  } catch (error) {
    return failed(error);
  }
}
