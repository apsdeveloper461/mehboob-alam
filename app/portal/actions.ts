"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { z } from "zod";
import { formError, parseForm, type FormState } from "@/lib/forms";
import { endPortalSession, personAs, requestLink, requirePortal, redeemLink } from "@/lib/portal/auth";
import { partnerAddLead } from "@/lib/portal/data";
import { salesAddNote, salesMoveStage, salesSetStep, setJobStatus } from "@/lib/portal/team";
import { countAttempt, minutesBlocked } from "@/lib/rate-limit";
import { deliverSchema, nextStepSchema, partnerLeadSchema, portalEmailSchema, salesNoteSchema, stageMoveSchema } from "@/lib/schemas/portal";

/**
 * Everything a portal page can ask the server to do. Each action checks the
 * signed-in account and its role itself, as pages can be called from anywhere.
 */

/** Sends a sign-in link. The answer is the same whether or not the address has access. */
export async function requestLinkAction(_previous: FormState, form: FormData): Promise<FormState> {
  const parsed = parseForm(portalEmailSchema, form);
  if (!parsed.success) return parsed.state;
  const wait = await minutesBlocked("portal-link", 10);
  if (wait) return formError(`Too many tries. Wait ${wait} minute${wait === 1 ? "" : "s"} and try again.`, form);
  await countAttempt("portal-link", 30);
  // Sent after the answer, so how long it takes says nothing about the address.
  after(() => requestLink(parsed.data.email).catch((error) => console.error("Portal link failed", error)));
  return { ok: true, message: "sent", stamp: Date.now() };
}

/** Uses a sign-in link, then opens the dashboard. */
export async function redeemLinkAction(token: string): Promise<FormState> {
  let signedIn = false;
  try {
    signedIn = await redeemLink(token);
  } catch (error) {
    console.error("Portal sign-in failed", error);
    return formError("Signing in didn't work. Try again.");
  }
  if (!signedIn) return formError("This link has been used or has run out. Ask for a new one.");
  redirect("/portal");
}

export async function signOutAction() {
  await endPortalSession();
  redirect("/portal/login");
}

/** A partner sends a lead. */
export async function partnerLeadAction(_previous: FormState, form: FormData): Promise<FormState> {
  const user = await requirePortal("partner");
  const partner = personAs(user, "partner");
  if (!partner) return formError("Only partners can send leads.");
  const parsed = parseForm(partnerLeadSchema, form);
  if (!parsed.success) return parsed.state;
  try {
    const result = await partnerAddLead(partner, parsed.data, "portal");
    revalidatePath("/portal/partner");
    return result === "added"
      ? { ok: true, message: `Thank you. ${parsed.data.name} is added, and you'll see their progress below.`, stamp: Date.now() }
      : { ok: false, message: `${parsed.data.name} is already known to us, so they weren't added again.`, stamp: Date.now() };
  } catch (error) {
    console.error("Partner lead failed", error);
    return formError("That didn't save. Try again.", form);
  }
}

/* ------------------------------------------------------------ Salespeople */

const idSchema = z.coerce.number().int().positive();

async function salesperson() {
  const person = personAs(await requirePortal("salesperson"), "salesperson");
  if (!person) throw new Error("Only salespeople can do this.");
  return person;
}

async function change(work: () => Promise<unknown>, message: string, paths: string[], form?: FormData): Promise<FormState> {
  try {
    await work();
  } catch (error) {
    console.error("Portal change failed", error);
    return formError(error instanceof Error ? error.message : "That didn't save. Try again.", form);
  }
  for (const path of paths) revalidatePath(path);
  return { ok: true, message, stamp: Date.now() };
}

export async function salesNoteAction(leadId: number, _previous: FormState, form: FormData): Promise<FormState> {
  const person = await salesperson();
  const parsed = parseForm(salesNoteSchema, form);
  if (!parsed.success) return parsed.state;
  const id = idSchema.parse(leadId);
  return change(() => salesAddNote(person, id, parsed.data), "Saved.", [`/portal/sales/${id}`], form);
}

export async function nextStepAction(leadId: number, _previous: FormState, form: FormData): Promise<FormState> {
  const person = await salesperson();
  const parsed = parseForm(nextStepSchema, form);
  if (!parsed.success) return parsed.state;
  const id = idSchema.parse(leadId);
  return change(() => salesSetStep(person, id, parsed.data), "Next step saved.", ["/portal/sales", `/portal/sales/${id}`], form);
}

export async function stageMoveAction(leadId: number, _previous: FormState, form: FormData): Promise<FormState> {
  const person = await salesperson();
  const parsed = parseForm(stageMoveSchema, form);
  if (!parsed.success) return parsed.state;
  const id = idSchema.parse(leadId);
  return change(() => salesMoveStage(person, id, parsed.data), "Stage saved.", ["/portal/sales", `/portal/sales/${id}`], form);
}

/* ------------------------------------------------------------- Developers */

async function developer() {
  const person = personAs(await requirePortal("developer"), "developer");
  if (!person) throw new Error("Only developers can do this.");
  return person;
}

export async function jobStatusAction(shareId: number, status: "todo" | "in_progress"): Promise<FormState> {
  const person = await developer();
  const next = z.enum(["todo", "in_progress"]).parse(status);
  return change(() => setJobStatus(person, idSchema.parse(shareId), next), next === "in_progress" ? "Started. Good luck." : "Moved back.", ["/portal/work"]);
}

export async function deliverJobAction(shareId: number, _previous: FormState, form: FormData): Promise<FormState> {
  const person = await developer();
  const parsed = parseForm(deliverSchema, form);
  if (!parsed.success) return parsed.state;
  return change(() => setJobStatus(person, idSchema.parse(shareId), "delivered", parsed.data.url ? parsed.data : undefined), "Marked delivered. Thank you.", ["/portal/work"], form);
}
