"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { addActivities, countOutreach, createLead, deleteActivity, deleteLead, getLead, updateLead } from "@/lib/crm/db";
import { ACTIVITY_KINDS, CHANNEL_KEYS, STAGE_KEYS } from "@/lib/crm/schema";
import { formError, formSuccess, parseForm, type FormState } from "@/lib/forms";
import { leadFormSchema, noteSchema } from "@/lib/schemas/crm";

export type LeadFormState = FormState;

const refresh = () => revalidatePath("/admin/crm", "layout");
const problem = (error: unknown) => {
  console.error("CRM change failed", error);
  return error instanceof Error ? `Not saved. ${error.message}` : "Not saved. Try again.";
};

/** Creates a lead when `id` is null, otherwise saves the one with that id. */
export async function saveLead(id: number | null, _previous: LeadFormState, form: FormData): Promise<LeadFormState> {
  await requireAdmin();
  const parsed = parseForm(leadFormSchema, form);
  if (!parsed.success) return parsed.state;
  const { note, ...lead } = parsed.data;
  let created: number;
  try {
    if (id !== null) {
      await updateLead(id, lead);
      refresh();
      return formSuccess("Saved.");
    }
    created = await createLead(lead, note ? { kind: "note", body: note } : undefined);
  } catch (error) {
    return formError(problem(error), form);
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

export type NoteState = FormState;

export async function addNote(id: number, _previous: NoteState, form: FormData): Promise<NoteState> {
  await requireAdmin();
  const parsed = parseForm(noteSchema, form);
  if (!parsed.success) return parsed.state;
  try {
    await addActivities([{ lead_id: idSchema.parse(id), kind: parsed.data.kind as (typeof ACTIVITY_KINDS)[number][0], body: parsed.data.body }]);
  } catch (error) {
    return formError(problem(error), form);
  }
  refresh();
  return formSuccess("Added to the history.");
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
