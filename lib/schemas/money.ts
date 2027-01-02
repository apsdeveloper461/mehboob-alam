import { z } from "zod";
import { LINE_KINDS, type LineKind } from "@/lib/crm/money";

/**
 * Forms for sales and their money, shared by the browser and the server actions.
 * People type dollars and percentages; the database keeps cents and basis points.
 */

const NONE = "none";

/** "$1,234.50" → 123450 cents. */
export const cents = (label: string, { min = 0 }: { min?: number } = {}) =>
  z.preprocess(
    (v) => (typeof v === "string" ? v.replace(/[,$\s]/g, "") : v),
    z.coerce
      .number(`Add the ${label} in dollars.`)
      .min(min / 100, min > 0 ? `Add the ${label}.` : "Use 0 or more.")
      .max(1_000_000, "That amount is too high.")
      .transform((dollars) => Math.round(dollars * 100)),
  );

/** "2.5" or "2.5%" → 250 basis points. */
export const basisPoints = z.preprocess(
  (v) => (typeof v === "string" ? (v.replace(/[%\s]/g, "") === "" ? "0" : v.replace(/[%\s]/g, "")) : v),
  z.coerce
    .number("Write a percentage, like 2.5.")
    .min(0, "Use 0 or more.")
    .max(100, "Use 100 or less.")
    .transform((p) => Math.round(p * 100)),
);

export const optionalId = z.preprocess((v) => (v === undefined || v === "" || v === NONE ? null : v), z.coerce.number().int().positive().nullable());

export const saleSchema = z.object({
  title: z.string().trim().min(1, "Say what was sold.").max(200, "Keep this under 200 characters."),
  price_cents: cents("sale price"),
  closed_on: z.iso.date("Pick the day it was closed."),
  package: z.preprocess((v) => (v === undefined || v === NONE ? "" : v), z.string().trim().max(100, "Keep this under 100 characters.")),
  payment_method_id: optionalId,
  note: z.preprocess((v) => v ?? "", z.string().trim().max(2000, "Keep this under 2,000 characters.")),
});
export type SaleInput = z.infer<typeof saleSchema>;

/** A fee, tax or cost line: a percentage of the sale price or a fixed amount. */
export const lineSchema = z
  .object({
    kind: z.enum(LINE_KINDS.map(([k]) => k) as [LineKind, ...LineKind[]], "Pick what kind of line it is."),
    label: z.string().trim().min(1, "Give it a name, like Payoneer or Hosting.").max(120, "Keep this under 120 characters."),
    basis: z.enum(["percent", "fixed"], "Pick a percentage or a fixed amount."),
    value: z.string().trim().min(1, "Add the amount."),
  })
  .transform((v, ctx) => {
    const parsed = v.basis === "percent" ? basisPoints.safeParse(v.value) : cents("amount").safeParse(v.value);
    if (!parsed.success) {
      ctx.addIssue({ code: "custom", path: ["value"], message: parsed.error.issues[0]?.message ?? "That amount doesn't look right." });
      return z.NEVER;
    }
    return { kind: v.kind, label: v.label, percent_bp: v.basis === "percent" ? parsed.data : null, amount_cents: v.basis === "fixed" ? parsed.data : null };
  });
export type LineInput = z.infer<typeof lineSchema>;

/** A way you get paid, with what it takes on the way and how a client pays by it. */
export const methodSchema = z.preprocess(
  (value) => ({ instructions: "", pay_link: "", ...(value as Record<string, unknown>), active: (value as Record<string, unknown>).active === "on" }),
  z.object({
    name: z.string().trim().min(1, "Name it, like Payoneer or Wise.").max(60, "Keep this under 60 characters."),
    transaction_bp: basisPoints,
    withdrawal_bp: basisPoints,
    active: z.boolean(),
    instructions: z.string().trim().max(2000, "Keep this under 2,000 characters."),
    pay_link: z.union([
      z.literal(""),
      z.string().trim().url("Use a full link, starting with https://.").startsWith("https://", "Use a link starting with https://.").max(500, "Keep the link under 500 characters."),
    ]),
  }),
);
export type MethodInput = z.infer<typeof methodSchema>;

export const moneySettingsSchema = z.object({ tax_bp: basisPoints });
export type MoneySettings = z.infer<typeof moneySettingsSchema>;

/** An order from Fiverr or Upwork: the buyer becomes a won lead, brought by the platform, with its sale. */
export const orderSchema = z.object({
  platform_id: z.coerce.number("Pick the platform.").int().positive("Pick the platform."),
  name: z.string().trim().min(1, "Add the buyer's name or username.").max(120, "Keep this under 120 characters."),
  business: z.preprocess((v) => v ?? "", z.string().trim().max(120, "Keep this under 120 characters.")),
  country: z.preprocess((v) => v ?? "", z.string().trim().max(80, "Keep this under 80 characters.")),
  order_ref: z.preprocess((v) => v ?? "", z.string().trim().max(80, "Keep this under 80 characters.")),
  title: z.string().trim().min(1, "Say what was sold.").max(200, "Keep this under 200 characters."),
  package: z.preprocess((v) => (v === undefined || v === NONE ? "" : v), z.string().trim().max(100, "Keep this under 100 characters.")),
  price_cents: cents("order price", { min: 1 }),
  closed_on: z.iso.date("Pick the day the order came in."),
  payment_method_id: optionalId,
  note: z.preprocess((v) => v ?? "", z.string().trim().max(2000, "Keep this under 2,000 characters.")),
});
export type OrderInput = z.infer<typeof orderSchema>;
