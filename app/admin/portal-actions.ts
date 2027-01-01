"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { formError, parseForm, type FormState } from "@/lib/forms";
import { copyLinkFor, emailLinkTo, signOutEverywhere } from "@/lib/portal/auth";
import { addProjectLink, deleteProjectLink, setPortalAccess } from "@/lib/portal/data";
import { dropLeadKey, makeLeadKey } from "@/lib/portal/push";
import { projectLinkSchema } from "@/lib/schemas/portal";
import { supabase } from "@/lib/supabase";

/**
 * The portal switches on a person's or client's page. Every action looks the
 * email up from the row itself, so a link only ever goes to the address on file.
 */

const idSchema = z.coerce.number().int().positive();
const kindSchema = z.enum(["person", "lead"]);
type Kind = z.infer<typeof kindSchema>;

const refresh = () => revalidatePath("/admin/crm", "layout");

async function emailOf(kind: Kind, id: number): Promise<string> {
  const { data, error } = await supabase()
    .from(kind === "person" ? "crm_people" : "crm_leads")
    .select("email")
    .eq("id", idSchema.parse(id))
    .maybeSingle<{ email: string }>();
  if (error) throw new Error(error.message);
  if (!data?.email) throw new Error("Add their email address first.");
  return data.email;
}

async function run(work: () => Promise<unknown>, message: string): Promise<FormState> {
  await requireAdmin();
  try {
    await work();
  } catch (error) {
    return formError(error instanceof Error ? error.message : "That didn't work. Try again.");
  }
  refresh();
  return { ok: true, message, stamp: Date.now() };
}

export async function setPortalAccessAction(kind: Kind, id: number, on: boolean) {
  return run(
    async () => {
      const k = kindSchema.parse(kind);
      if (on) await emailOf(k, id);
      await setPortalAccess(k, idSchema.parse(id), on === true);
      if (!on) await signOutEverywhere(await emailOf(k, id)).catch(() => undefined);
    },
    on ? "They can sign in now. Send them a link." : "Portal access is off, and they're signed out.",
  );
}

export async function emailPortalLinkAction(kind: Kind, id: number) {
  return run(async () => emailLinkTo(await emailOf(kindSchema.parse(kind), id)), "Sign-in link sent. It works for 15 minutes.");
}

/** A link you send yourself. It's shown once, here, and works once in the next 24 hours. */
export async function copyPortalLinkAction(kind: Kind, id: number): Promise<{ ok: true; url: string } | { ok: false; message: string }> {
  await requireAdmin();
  try {
    return { ok: true, url: await copyLinkFor(await emailOf(kindSchema.parse(kind), id)) };
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : "That didn't work. Try again." };
  }
}

export async function signOutPortalAction(kind: Kind, id: number) {
  return run(async () => signOutEverywhere(await emailOf(kindSchema.parse(kind), id)), "Signed out on every device.");
}

export async function addProjectLinkAction(leadId: number, _previous: FormState, form: FormData): Promise<FormState> {
  await requireAdmin();
  const parsed = parseForm(projectLinkSchema, form);
  if (!parsed.success) return parsed.state;
  return run(() => addProjectLink(idSchema.parse(leadId), parsed.data), "Link added. The client sees it in their portal.");
}

export async function deleteProjectLinkAction(id: number) {
  return run(() => deleteProjectLink(idSchema.parse(id)), "Link removed.");
}

/* ------------------------------------------------------ Partner lead address */

/** Makes a partner's private lead address. It is shown once; any old one stops working. */
export async function makeLeadKeyAction(personId: number): Promise<{ ok: true; url: string } | { ok: false; message: string }> {
  await requireAdmin();
  try {
    const url = await makeLeadKey(idSchema.parse(personId));
    refresh();
    return { ok: true, url };
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : "That didn't work. Try again." };
  }
}

export async function dropLeadKeyAction(personId: number) {
  return run(() => dropLeadKey(idSchema.parse(personId)), "Lead address turned off.");
}
