"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { addActivities, countOutreach, createLead, deleteActivity, deleteLead, getLead, updateLead } from "@/lib/crm/db";
import { ACTIVITY_KINDS, CHANNEL_KEYS, leadSchema, STAGE_KEYS, type LeadInput } from "@/lib/crm/schema";

export type LeadFormState = {
  message?: string;
  saved?: boolean;
  errors?: Partial<Record<keyof LeadInput, string>>;
  /** What was typed, so the form can show it again: React empties a form after it is sent. */
  values?: Record<string, string>;
  stamp?: number;
};

const refresh = () => revalidatePath("/admin/crm", "layout");
const problem = (error: unknown) => {
  console.error("CRM change failed", error);
  return error instanceof Error ? `Not saved. ${error.message}` : "Not saved. Try again.";
};

/** Creates a lead when `id` is null, otherwise saves the one with that id. */
export async function saveLead(id: number | null, _previous: LeadFormState, form: FormData): Promise<LeadFormState> {
  await requireAdmin();
  const fields = Object.fromEntries(Object.keys(leadSchema.shape).map((k) => [k, String(form.get(k) ?? "")]));
  const parsed = leadSchema.safeParse({ ...fields, value_usd: fields.value_usd || "0" });
  if (!parsed.success) {
    const errors: LeadFormState["errors"] = {};
    for (const issue of parsed.error.issues) errors[issue.path[0] as keyof LeadInput] ??= issue.message;
    return { message: "Check the highlighted fields.", errors, values: { ...fields, note: String(form.get("note") ?? "") }, stamp: Date.now() };
  }
  let created: number;
  try {
    if (id !== null) {
      await updateLead(id, parsed.data);
      refresh();
      return { saved: true, message: "Saved.", stamp: Date.now() };
    }
    const note = String(form.get("note") ?? "").trim().slice(0, 5000);
    created = await createLead(parsed.data, note ? { kind: "note", body: note } : undefined);
  } catch (error) {
    return { message: problem(error), values: { ...fields, note: String(form.get("note") ?? "") }, stamp: Date.now() };
  }
  refresh();
  redirect(`/admin/crm/leads/${created}`);
}

const idSchema = z.coerce.number().int().positive();

export async function moveLead(id: number, stage: string): Promise<{ error?: string }> {
  await requireAdmin();
  const parsed = z.object({ id: idSchema, stage: z.enum(STAGE_KEYS) }).safeParse({ id, stage });
  if (!parsed.success) return { error: "Unknown stage." };
  try {
    await updateLead(parsed.data.id, { stage: parsed.data.stage });
  } catch (error) {
    return { error: problem(error) };
  }
  refresh();
  return {};
}

export type NoteState = { message?: string; added?: number };

export async function addNote(id: number, previous: NoteState, form: FormData): Promise<NoteState> {
  await requireAdmin();
  const parsed = z
    .object({
      kind: z.enum(ACTIVITY_KINDS.map((k) => k[0])),
      body: z.string().trim().min(1, "Write something first.").max(5000, "Keep it under 5,000 characters."),
    })
    .safeParse({ kind: form.get("kind"), body: form.get("body") });
  if (!parsed.success) return { message: parsed.error.issues[0].message };
  try {
    await addActivities([{ lead_id: idSchema.parse(id), ...parsed.data }]);
  } catch (error) {
    return { message: problem(error) };
  }
  refresh();
  return { added: (previous.added ?? 0) + 1 };
}

export async function removeActivity(id: number) {
  await requireAdmin();
  await deleteActivity(idSchema.parse(id));
  refresh();
}

/** Marks the next step done: it goes into the history and the lead waits for a new one. */
export async function completeStep(id: number) {
  await requireAdmin();
  const lead = await getLead(idSchema.parse(id));
  if (!lead) return;
  if (lead.next_step) await addActivities([{ lead_id: lead.id, kind: "note", body: `Done: ${lead.next_step}` }]);
  await updateLead(lead.id, { next_step: "", next_step_on: "" });
  refresh();
}

export async function removeLead(id: number) {
  await requireAdmin();
  await deleteLead(idSchema.parse(id));
  refresh();
  redirect("/admin/crm/leads");
}

export async function bumpOutreach(channel: string, by: 1 | -1): Promise<{ sent?: number; error?: string }> {
  await requireAdmin();
  const parsed = z.object({ channel: z.enum(CHANNEL_KEYS), by: z.union([z.literal(1), z.literal(-1)]) }).safeParse({ channel, by });
  if (!parsed.success) return { error: "Unknown channel." };
  try {
    const sent = await countOutreach(parsed.data.channel, parsed.data.by);
    refresh();
    return { sent };
  } catch (error) {
    return { error: problem(error) };
  }
}
