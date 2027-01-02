"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { emailProposal, markProposalSent, saveProposal, withdrawProposal, writeProposalWithAgent } from "@/lib/crm/after-sale";
import "@/lib/crm/automation";
import { createContract, emailContract, markContractSent, saveContract, voidContract } from "@/lib/crm/contracts";
import { templateSchema } from "@/lib/documents/kinds";
import { detailsSchema, docLookSchema } from "@/lib/documents/look";
import { resetDocTemplate, saveDetails, saveDocLook, saveDocTemplate } from "@/lib/documents/store";
import { contractFormSchema, documentEmailSchema, proposalFormSchema } from "@/lib/schemas/crm";

/**
 * The document studio: the look every document is drawn in, who they're from, the templates new
 * documents start from, and saving and sending a proposal from its editor.
 */

type Result = { ok: boolean; message: string; errors?: Record<string, string> };

const errorsOf = (issues: z.core.$ZodIssue[]) => {
  const errors: Record<string, string> = {};
  for (const issue of issues) {
    const key = String(issue.path[0] ?? "form");
    errors[key] ??= issue.message;
  }
  return errors;
};

async function run(work: () => Promise<unknown>, message: string, paths: string[]): Promise<Result> {
  await requireAdmin();
  try {
    await work();
  } catch (error) {
    console.error("Document action failed", error);
    return { ok: false, message: error instanceof Error ? error.message : "Something went wrong. Try again." };
  }
  for (const path of paths) revalidatePath(path, path.endsWith("/crm") ? "layout" : "page");
  return { ok: true, message };
}

export async function saveDocLookAction(input: unknown): Promise<Result> {
  await requireAdmin();
  const parsed = docLookSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Check the highlighted fields.", errors: errorsOf(parsed.error.issues) };
  return run(() => saveDocLook(parsed.data), "Saved. Every document uses this look from now on.", ["/admin/documents", "/admin/crm"]);
}

export async function saveDetailsAction(input: unknown): Promise<Result> {
  await requireAdmin();
  const parsed = detailsSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Check the highlighted fields.", errors: errorsOf(parsed.error.issues) };
  return run(() => saveDetails(parsed.data), "Saved. Your business details show on every document.", ["/admin/documents", "/admin/documents/details", "/admin/crm"]);
}

export async function saveTemplateAction(input: unknown): Promise<Result> {
  await requireAdmin();
  const parsed = templateSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0].message, errors: errorsOf(parsed.error.issues) };
  const { key, subject, body } = parsed.data;
  return run(() => saveDocTemplate(key, { subject, body }), "Saved. New documents start from this.", ["/admin/documents/templates"]);
}

export async function resetTemplateAction(key: unknown): Promise<Result> {
  await requireAdmin();
  const parsed = templateSchema.shape.key.safeParse(key);
  if (!parsed.success) return { ok: false, message: "That template doesn't exist." };
  return run(() => resetDocTemplate(parsed.data), "Back to the starting text.", ["/admin/documents/templates"]);
}

const idSchema = z.coerce.number().int().positive();

/** Saves a proposal from its editor. The form sends "What they get" as one line per item. */
export async function saveProposalDocAction(id: number, input: Record<string, string>): Promise<Result> {
  await requireAdmin();
  const parsed = proposalFormSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Check the highlighted fields.", errors: errorsOf(parsed.error.issues) };
  return run(() => saveProposal(idSchema.parse(id), parsed.data), "Saved.", ["/admin/crm", "/admin/crm/proposals"]);
}

export const markProposalSentAction = async (id: number) =>
  run(() => markProposalSent(idSchema.parse(id)), "Marked as sent. Copy their link into your email, and attach the PDF.", ["/admin/crm", "/admin/crm/proposals"]);
export const withdrawProposalDocAction = async (id: number) => run(() => withdrawProposal(idSchema.parse(id)), "Withdrawn. The link no longer opens.", ["/admin/crm", "/admin/crm/proposals"]);
export const proposalAgentAction = async (id: number) => run(() => writeProposalWithAgent(idSchema.parse(id)), "Rewritten. Check it before sending.", ["/admin/crm", "/admin/crm/proposals"]);

export async function emailProposalAction(id: number, input: unknown): Promise<Result> {
  await requireAdmin();
  const parsed = documentEmailSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0].message, errors: errorsOf(parsed.error.issues) };
  return run(() => emailProposal(idSchema.parse(id), parsed.data), "Sent, with the PDF attached.", ["/admin/crm", "/admin/crm/proposals"]);
}

/* ------------------------------------------------------------ Contracts */

const CONTRACT_PATHS = ["/admin/crm", "/admin/crm/contracts"];

/** A new contract for a lead, from a proposal or their latest one; opens it to edit. */
export async function newContractAction(leadId: number, proposalId?: number | null): Promise<Result> {
  await requireAdmin();
  let id: number;
  try {
    id = await createContract(idSchema.parse(leadId), proposalId ? idSchema.parse(proposalId) : null);
  } catch (error) {
    console.error("Making a contract failed", error);
    return { ok: false, message: error instanceof Error ? error.message : "Something went wrong. Try again." };
  }
  for (const path of CONTRACT_PATHS) revalidatePath(path, path === "/admin/crm" ? "layout" : "page");
  redirect(`/admin/crm/contracts/${id}`);
}

/** Saves a contract from its editor. The form sends "The work" as one line per item. */
export async function saveContractDocAction(id: number, input: Record<string, string>): Promise<Result> {
  await requireAdmin();
  const parsed = contractFormSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Check the highlighted fields.", errors: errorsOf(parsed.error.issues) };
  return run(() => saveContract(idSchema.parse(id), parsed.data), "Saved.", CONTRACT_PATHS);
}

export const markContractSentAction = async (id: number) => run(() => markContractSent(idSchema.parse(id)), "Marked as sent. Copy their link into your email so they can sign.", CONTRACT_PATHS);
export const voidContractAction = async (id: number) => run(() => voidContract(idSchema.parse(id)), "Voided. The link no longer opens for signing.", CONTRACT_PATHS);

export async function emailContractAction(id: number, input: unknown): Promise<Result> {
  await requireAdmin();
  const parsed = documentEmailSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0].message, errors: errorsOf(parsed.error.issues) };
  return run(() => emailContract(idSchema.parse(id), parsed.data), "Sent, with the PDF attached. They sign on their page.", CONTRACT_PATHS);
}
