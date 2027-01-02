import { z } from "zod";
import { OWED_WHEN, PARTS, ROLES, WORK_STATUSES, type OwedWhen, type Part, type Role, type Rule, type WorkStatus } from "@/lib/crm/money";
import { basisPoints, cents, optionalId } from "./money";

/**
 * Forms for people, their pay rules, their shares of a sale and payouts to them.
 * Shared by the browser and the server actions.
 */

const NONE = "none";
const text = (max: number) => z.preprocess((v) => v ?? "", z.string().trim().max(max, `Keep this under ${max.toLocaleString("en-US")} characters.`));
const ticked = z.preprocess((v) => v === "on" || v === true || v === "true", z.boolean());
const list = (v: unknown): unknown[] => (v === undefined ? [] : Array.isArray(v) ? v : [v]);
const enumOf = <T extends string>(pairs: readonly (readonly [T, ...string[]])[], message: string) => z.enum(pairs.map(([k]) => k) as [T, ...T[]], message);

/* ------------------------------------------------------------- Pay rules */

/**
 * The rule editor sends a fixed amount, or a ladder of steps: every step but the
 * last has an "under $X" limit, and the last covers everything above. So steps
 * never overlap or leave gaps, and one step applies to the whole amount.
 */
const ruleFields = z.object({
  // Missing when a person follows their role's rule, so the editor isn't shown.
  rule_type: z.enum(["percent", "fixed"]).catch("percent"),
  amount: z.string().default(""),
  step_under: z.array(z.string()),
  step_percent: z.array(z.string()),
  condition_on: z.enum(["price", "net"]).catch("price"),
  paid_on: z.enum(["price", "net"]).catch("price"),
});

const toRule = (v: z.infer<typeof ruleFields>, ctx: z.RefinementCtx): Rule => {
  if (v.rule_type === "fixed") {
    const amount = cents("amount").safeParse(v.amount.trim() === "" ? undefined : v.amount);
    if (!amount.success) {
      ctx.addIssue({ code: "custom", path: ["amount"], message: v.amount.trim() === "" ? "Add the amount." : (amount.error.issues[0]?.message ?? "That amount doesn't look right.") });
      return z.NEVER;
    }
    return { type: "fixed", amount_cents: amount.data };
  }
  const percents = v.step_percent.map((p, i) => {
    const parsed = basisPoints.safeParse(p);
    if (p.trim() === "" || !parsed.success) ctx.addIssue({ code: "custom", path: ["step_percent", i], message: p.trim() === "" ? "Add the percentage." : (parsed.error?.issues[0]?.message ?? "Write a percentage, like 10.") });
    return parsed.success ? parsed.data : 0;
  });
  const limits = v.step_under.map((u, i) => {
    const parsed = cents("limit", { min: 1 }).safeParse(u.trim() === "" ? undefined : u);
    if (!parsed.success) ctx.addIssue({ code: "custom", path: ["step_under", i], message: u.trim() === "" ? "Add where this step ends." : (parsed.error.issues[0]?.message ?? "That amount doesn't look right.") });
    return parsed.success ? parsed.data : 0;
  });
  limits.forEach((limit, i) => {
    if (i > 0 && limit > 0 && limit <= limits[i - 1]) ctx.addIssue({ code: "custom", path: ["step_under", i], message: "Make each step end higher than the one before." });
  });
  if (percents.length === 0 || percents.length !== limits.length + 1) ctx.addIssue({ code: "custom", path: ["step_percent", 0], message: "Add at least one percentage." });
  return {
    type: "percent",
    condition_on: v.condition_on,
    paid_on: v.paid_on,
    steps: percents.map((percent_bp, i) => ({ min_cents: i === 0 ? 0 : limits[i - 1], max_cents: i < limits.length ? limits[i] : null, percent_bp })),
  };
};

const withLists = (value: unknown) => {
  const v = { ...(value as Record<string, unknown>) };
  return { ...v, step_under: list(v.step_under), step_percent: list(v.step_percent) };
};

/** A role's default rule and when its pay becomes owed. */
export const roleRuleSchema = z.preprocess(
  withLists,
  ruleFields.extend({ owed_when: enumOf(OWED_WHEN, "Pick when they're owed.") }).transform((v, ctx) => ({ rule: toRule(v, ctx), owed_when: v.owed_when as OwedWhen })),
);
export type RoleRuleInput = z.infer<typeof roleRuleSchema>;

/** A person's pay: their role's rule, or one of their own. */
export const personRuleSchema = z.preprocess(
  withLists,
  ruleFields.extend({ rule_mode: z.enum(["role", "own"]).catch("role") }).transform((v, ctx) => (v.rule_mode === "role" ? { rule: null } : { rule: toRule(v, ctx) })),
);
export type PersonRuleInput = z.infer<typeof personRuleSchema>;

/* ---------------------------------------------------------------- People */

export const personSchema = z
  .object({
    name: z.string().trim().min(1, "Add their name.").max(120, "Keep this under 120 characters."),
    email: z.preprocess((v) => v ?? "", z.union([z.literal(""), z.email("That email doesn't look right.").max(200)])),
    role: enumOf(ROLES, "Pick their role."),
    job_title: text(80),
    active: ticked,
    note: text(2000),
    fee: z.preprocess((v) => v ?? "", z.string()),
  })
  .transform((v, ctx) => {
    let fee_bp: number | null = null;
    if (v.role === "platform") {
      const parsed = basisPoints.safeParse(v.fee);
      if (!parsed.success) ctx.addIssue({ code: "custom", path: ["fee"], message: parsed.error.issues[0]?.message ?? "Write a percentage, like 20." });
      else fee_bp = parsed.data;
    }
    const { fee: _fee, ...rest } = v;
    return { ...rest, role: v.role as Role, fee_bp };
  });
export type PersonInput = z.infer<typeof personSchema>;

/* ---------------------------------------------------------------- Shares */

/** Blank means "work it out from their rule". */
const optionalCents = z.preprocess((v) => (typeof v === "string" && v.trim() === "" ? null : (v ?? null)), z.union([z.null(), cents("amount")]));
const optionalDate = z.preprocess((v) => v ?? "", z.union([z.literal(""), z.iso.date("Pick a date.")]));

export const addShareSchema = z.object({
  person_id: z.preprocess((v) => (v === NONE ? undefined : v), z.coerce.number("Pick who it is.").int().positive("Pick who it is.")),
  part: enumOf(PARTS, "Pick what they did."),
  amount_cents: optionalCents,
  work: text(2000),
  due_on: optionalDate,
});
export type AddShareInput = z.infer<typeof addShareSchema> & { part: Part };

export const shareSchema = z.object({
  amount_cents: optionalCents,
  work: text(2000),
  due_on: optionalDate,
  status: enumOf(WORK_STATUSES, "Pick how far along it is.").catch("todo"),
});
export type ShareInput = Omit<z.infer<typeof shareSchema>, "status"> & { status: WorkStatus };

/* --------------------------------------------------------------- Payouts */

export const payoutSchema = z.object({
  amount_cents: cents("amount", { min: 1 }),
  paid_on: z.iso.date("Pick the day you paid."),
  method: text(60),
  note: text(500),
});
export type PayoutInput = z.infer<typeof payoutSchema>;

/** The payout form: the payout, plus whether to email them the receipt. The proof file comes with it. */
export const recordPayoutSchema = payoutSchema.extend({
  email_receipt: z.preprocess((v) => v === "on" || v === true, z.boolean()),
});

/** The words on one payout's receipt. */
export const payoutNotesSchema = z.object({ notes: z.string().trim().max(5000, "Keep this under 5,000 characters.") });

/** Who brought a lead and which salesperson works it, on the lead form. */
export const leadPeopleFields = { brought_by: optionalId, assigned_to: optionalId };
