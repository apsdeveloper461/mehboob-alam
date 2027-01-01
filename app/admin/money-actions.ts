"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { addLine, addSalePayment, createSale, deleteLine, deleteMethod, deleteSale, saveMethod, saveMoneySettings, updateLine, updateSale } from "@/lib/crm/sales";
import { deleteCost, saveCost } from "@/lib/crm/costs";
import { logOrder } from "@/lib/crm/orders";
import { echoValues, parseForm } from "@/lib/forms";
import { costSchema } from "@/lib/schemas/costs";
import { paymentSchema } from "@/lib/schemas/crm";
import { lineSchema, methodSchema, moneySettingsSchema, orderSchema, saleSchema } from "@/lib/schemas/money";
import type { FormResult } from "./email-actions";

const refresh = () => revalidatePath("/admin/crm", "layout");
const idSchema = z.coerce.number().int().positive();

/** Runs one change. With the form, what was typed comes back if it fails, so no edit is lost. */
async function run(work: () => Promise<unknown>, message: string, form?: FormData): Promise<FormResult> {
  await requireAdmin();
  try {
    await work();
  } catch (error) {
    console.error("Money change failed", error);
    return { ok: false, message: error instanceof Error ? error.message : "Something went wrong. Try again.", values: form ? echoValues(form) : undefined, stamp: Date.now() };
  }
  refresh();
  return { ok: true, message, stamp: Date.now() };
}

/* ------------------------------------------------------------------ Sales */

/** Logs a Fiverr or Upwork order: a won lead, brought by the platform, and its sale. Then opens the sale. */
export async function logOrderAction(_previous: FormResult, form: FormData): Promise<FormResult> {
  await requireAdmin();
  const parsed = parseForm(orderSchema, form);
  if (!parsed.success) return parsed.state;
  let id: number;
  try {
    id = await logOrder(parsed.data);
  } catch (error) {
    console.error("Could not log the order", error);
    return { ok: false, message: error instanceof Error ? error.message : "Something went wrong. Try again.", values: echoValues(form), stamp: Date.now() };
  }
  refresh();
  redirect(`/admin/crm/sales/${id}`);
}

/** Records a sale for a lead, then opens it so its fees and costs can be checked. */
export async function recordSaleAction(leadId: number, _previous: FormResult, form: FormData): Promise<FormResult> {
  await requireAdmin();
  const parsed = parseForm(saleSchema, form);
  if (!parsed.success) return parsed.state;
  let id: number;
  try {
    id = await createSale(idSchema.parse(leadId), parsed.data);
  } catch (error) {
    console.error("Could not record the sale", error);
    return { ok: false, message: error instanceof Error ? error.message : "Something went wrong. Try again.", values: echoValues(form), stamp: Date.now() };
  }
  refresh();
  redirect(`/admin/crm/sales/${id}`);
}

export async function saveSaleAction(id: number, _previous: FormResult, form: FormData): Promise<FormResult> {
  await requireAdmin();
  const parsed = parseForm(saleSchema, form);
  if (!parsed.success) return parsed.state;
  return run(() => updateSale(idSchema.parse(id), parsed.data), "Saved.", form);
}

export async function deleteSaleAction(id: number): Promise<FormResult> {
  const result = await run(() => deleteSale(idSchema.parse(id)), "Deleted.");
  if (!result.ok) return result;
  redirect("/admin/crm/sales");
}

/* ------------------------------------------------- Fee, tax and cost lines */

export async function addLineAction(saleId: number, _previous: FormResult, form: FormData): Promise<FormResult> {
  await requireAdmin();
  const parsed = parseForm(lineSchema, form);
  if (!parsed.success) return parsed.state;
  return run(() => addLine(idSchema.parse(saleId), parsed.data), "Added.");
}

export async function saveLineAction(id: number, _previous: FormResult, form: FormData): Promise<FormResult> {
  await requireAdmin();
  const parsed = parseForm(lineSchema, form);
  if (!parsed.success) return parsed.state;
  return run(() => updateLine(idSchema.parse(id), parsed.data), "Saved.", form);
}

export const deleteLineAction = async (id: number) => run(() => deleteLine(idSchema.parse(id)), "Removed.");

export async function addSalePaymentAction(saleId: number, _previous: FormResult, form: FormData): Promise<FormResult> {
  await requireAdmin();
  const parsed = parseForm(paymentSchema, form);
  if (!parsed.success) return parsed.state;
  return run(() => addSalePayment(idSchema.parse(saleId), parsed.data), "Added.");
}

/* ------------------------------------------------------- Money settings */

export async function saveMethodAction(id: number | null, _previous: FormResult, form: FormData): Promise<FormResult> {
  await requireAdmin();
  const parsed = parseForm(methodSchema, form);
  if (!parsed.success) return parsed.state;
  return run(() => saveMethod(id == null ? null : idSchema.parse(id), parsed.data), id ? "Saved." : "Added.", id ? form : undefined);
}

export const deleteMethodAction = async (id: number) => run(() => deleteMethod(idSchema.parse(id)), "Removed. Sales that used it keep their fees.");

export async function saveMoneySettingsAction(_previous: FormResult, form: FormData): Promise<FormResult> {
  await requireAdmin();
  const parsed = parseForm(moneySettingsSchema, form);
  if (!parsed.success) return parsed.state;
  return run(() => saveMoneySettings(parsed.data), "Saved. New sales start with this tax.", form);
}

/* ------------------------------------------------------ Business costs */

export async function saveCostAction(id: number | null, _previous: FormResult, form: FormData): Promise<FormResult> {
  await requireAdmin();
  const parsed = parseForm(costSchema, form);
  if (!parsed.success) return parsed.state;
  return run(() => saveCost(id == null ? null : idSchema.parse(id), parsed.data), id ? "Saved." : "Added.", id ? form : undefined);
}

export const deleteCostAction = async (id: number) => run(() => deleteCost(idSchema.parse(id)), "Removed.");
