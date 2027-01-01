import { z } from "zod";
import { cents } from "./money";

/** Business costs that belong to no one sale, typed in dollars and kept in cents. */

export const COST_CATEGORIES = [
  ["tools", "Tools and software"],
  ["subscriptions", "Subscriptions"],
  ["ads", "Ads and marketing"],
  ["hardware", "Computer and equipment"],
  ["services", "Services you paid for"],
  ["other", "Other"],
] as const;
export type CostCategory = (typeof COST_CATEGORIES)[number][0];
export const costCategoryLabel = (c: string) => COST_CATEGORIES.find(([k]) => k === c)?.[1] ?? c;

export const COST_REPEATS = [
  ["once", "Once"],
  ["monthly", "Every month"],
] as const;

const blankToNull = (v: unknown) => (v === undefined || v === "" ? null : v);

export const costSchema = z
  .object({
    label: z.string().trim().min(1, "Say what it was, like Vercel or a new laptop.").max(120, "Keep this under 120 characters."),
    category: z.enum(COST_CATEGORIES.map(([k]) => k) as [CostCategory, ...CostCategory[]], "Pick what kind of cost it is."),
    amount_cents: cents("amount", { min: 1 }),
    repeats: z.enum(["once", "monthly"], "Pick once or every month."),
    started_on: z.iso.date("Pick the day you paid it."),
    ended_on: z.preprocess(blankToNull, z.iso.date("Pick a day, or leave it empty.").nullable()),
    note: z.preprocess((v) => v ?? "", z.string().trim().max(500, "Keep this under 500 characters.")),
  })
  .superRefine((v, ctx) => {
    if (v.ended_on && v.ended_on < v.started_on) ctx.addIssue({ code: "custom", path: ["ended_on"], message: "It can't stop before it started." });
  })
  .transform((v) => ({ ...v, ended_on: v.repeats === "monthly" ? v.ended_on : null }));
export type CostInput = z.infer<typeof costSchema>;
