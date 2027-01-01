"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { addFoundLeads, searchPlaces, setMonthlyLimit, skipPlace, type AddReport, type FinderPage } from "@/lib/crm/finder";
import { addFoundSchema, finderLimitSchema, finderSearchSchema, placeIdSchema } from "@/lib/schemas/finder";

/** The lead finder's buttons. Each answers with the result or an error in words. */

type Answer<T> = ({ ok: true } & T) | { ok: false; error: string };
const failed = (error: unknown, fallback: string): { ok: false; error: string } => {
  console.error("Lead finder action failed", error);
  return { ok: false, error: error instanceof Error ? error.message : fallback };
};
const firstIssue = (error: { issues: { message: string }[] }) => ({ ok: false as const, error: error.issues[0]?.message ?? "Check the form." });

export async function searchFinderAction(input: unknown): Promise<Answer<FinderPage>> {
  await requireAdmin();
  const parsed = finderSearchSchema.safeParse(input);
  if (!parsed.success) return firstIssue(parsed.error);
  try {
    const page = await searchPlaces(parsed.data);
    revalidatePath("/admin/crm/finder");
    return { ok: true, ...page };
  } catch (error) {
    return failed(error, "The search didn't work. Try again.");
  }
}

export async function addFoundLeadsAction(input: unknown): Promise<Answer<{ report: AddReport }>> {
  await requireAdmin();
  const parsed = addFoundSchema.safeParse(input);
  if (!parsed.success) return firstIssue(parsed.error);
  try {
    const report = await addFoundLeads(parsed.data);
    revalidatePath("/admin/crm", "layout");
    return { ok: true, report };
  } catch (error) {
    return failed(error, "The businesses couldn't be added. Try again.");
  }
}

export async function skipPlaceAction(placeId: unknown): Promise<Answer<object>> {
  await requireAdmin();
  const parsed = placeIdSchema.safeParse(placeId);
  if (!parsed.success) return firstIssue(parsed.error);
  try {
    await skipPlace(parsed.data);
    return { ok: true };
  } catch (error) {
    return failed(error, "That couldn't be hidden. Try again.");
  }
}

export async function saveFinderLimitAction(limit: unknown): Promise<Answer<object>> {
  await requireAdmin();
  const parsed = finderLimitSchema.safeParse(limit);
  if (!parsed.success) return firstIssue(parsed.error);
  try {
    await setMonthlyLimit(parsed.data);
    revalidatePath("/admin/crm/finder");
    return { ok: true };
  } catch (error) {
    return failed(error, "The limit couldn't be saved. Try again.");
  }
}
