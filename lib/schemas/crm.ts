import { z } from "zod";
import { settingsSchema, templateSchema } from "@/lib/crm/email-schema";
import { ACTIVITY_KINDS, leadSchema, SOURCE_KEYS } from "@/lib/crm/schema";
import { leadPeopleFields } from "./people";

/**
 * Schemas for the CRM's own forms, shared by the browser and the server
 * actions. Built on the database shapes in lib/crm so the rules live in one place.
 */

/** Dropdowns can't hold an empty choice, so "Not decided" is sent as this and saved as "". */
export const NONE = "none";

/** A box left out of the form (or a dropdown with nothing picked) counts as empty text. */
const blanks = (keys: string[]) => (value: unknown) => {
  const out: Record<string, unknown> = { ...(value as Record<string, unknown>) };
  for (const key of keys) if (out[key] === undefined || out[key] === NONE) out[key] = "";
  return out;
};

export const leadFormSchema = z.preprocess(
  blanks([...Object.keys(leadSchema.shape).filter((k) => k !== "sole_trader"), "note"]),
  leadSchema.extend({
    value_usd: z.preprocess((v) => (v === "" ? 0 : v), leadSchema.shape.value_usd),
    /** Only when adding a lead: how you found them. */
    note: z.string().trim().max(5000, "Keep it under 5,000 characters."),
    ...leadPeopleFields,
  }),
);

export const noteSchema = z.object({
  kind: z.enum(ACTIVITY_KINDS.map((k) => k[0]) as [string, ...string[]], "Pick what happened."),
  body: z.string().trim().min(1, "Write something first.").max(5000, "Keep it under 5,000 characters."),
});

export const sendEmailSchema = z.object({
  subject: z.string().trim().min(1, "Add a subject.").max(200, "Keep this under 200 characters."),
  body: z.string().trim().min(1, "Write the email.").max(10000, "Keep it under 10,000 characters."),
  replyTo: z.union([z.literal(""), z.coerce.number().int().positive()]).optional(),
});

export const doNotContactSchema = z.object({
  email: z.string().trim().min(1, "Add the email to block.").pipe(z.email("That email doesn't look right.")),
  note: z.string().trim().max(300, "Keep this under 300 characters.").default(""),
});

/** The settings form: tick boxes send "on", and "Don't send one" is NONE. */
export const settingsFormSchema = z.preprocess((value) => {
  const v = { ...(value as Record<string, unknown>) };
  return {
    ...v,
    weekdaysOnly: v.weekdaysOnly === "on",
    sequenceApproval: v.sequenceApproval === "on",
    welcomeTemplateId: !v.welcomeTemplateId || v.welcomeTemplateId === NONE ? null : v.welcomeTemplateId,
    postalAddress: v.postalAddress ?? "",
  };
}, settingsSchema);

export { templateSchema };

/* ---------------------------------------------------------------- Agents */

export const draftRequestSchema = z.object({
  purpose: z.string().trim().min(3, "Say what the email is for.").max(500, "Keep this under 500 characters."),
});

export const approveDraftSchema = z.object({
  subject: z.string().trim().min(1, "Add a subject.").max(300, "Keep this under 300 characters."),
  body: z.string().trim().min(1, "The email is empty.").max(50000, "That email is too long."),
});

const ticked = z.preprocess((v) => v === "on" || v === true, z.boolean());

export const agentSettingsFormSchema = z.object({
  autoResearch: ticked,
  callBriefs: ticked,
  replyAgent: ticked,
  morningBrief: ticked,
  briefTo: z.union([z.literal(""), z.email("That email doesn't look right.")]).default(""),
});

/** Automatic steps along the client journey, each with its own switch. */
export const journeySettingsFormSchema = z.object({
  contractOnAccept: ticked,
  invoiceOnSign: ticked,
  startOnDeposit: ticked,
  invoiceOnDelivery: ticked,
  receiptOnPaid: ticked,
  asksAfterDelivery: ticked,
  dailyAlert: ticked,
  alertTo: z.union([z.literal(""), z.email("That email doesn't look right.")]).default(""),
});

const MAX_IMPORT = 2_000_000;
const isFile = (v: unknown): v is File => typeof File !== "undefined" && v instanceof File && v.size > 0;

export const importSchema = z
  .object({
    file: z.unknown().optional(),
    pasted: z.string().max(MAX_IMPORT, "Paste less at once, or upload a file.").default(""),
    source: z.enum(SOURCE_KEYS).catch("other"),
    kind: z.string().trim().max(100, "Keep this under 100 characters.").default(""),
  })
  .superRefine((value, ctx) => {
    if (isFile(value.file) && value.file.size > MAX_IMPORT) ctx.addIssue({ code: "custom", path: ["file"], message: "Keep the file under 2 MB." });
    if (!isFile(value.file) && !value.pasted.trim()) ctx.addIssue({ code: "custom", path: ["file"], message: "Choose a CSV file or paste the rows." });
  });

/* ------------------------------------------------------------ After sale */

export const proposalSchema = z.object({
  title: z.string().trim().min(1, "Add a title.").max(200, "Keep this under 200 characters."),
  intro: z.string().trim().max(10000, "Keep this under 10,000 characters."),
  scope: z.array(z.string().trim().min(1).max(300, "Keep each line under 300 characters.")).min(1, "List at least one thing they get.").max(30, "Keep it to 30 lines or fewer."),
  price_usd: z.coerce.number().int("Use a whole number.").min(0, "Use 0 or more.").max(1_000_000, "That price is too high."),
  timeline: z.string().trim().max(200, "Keep this under 200 characters."),
  payment_plan: z.enum(["half", "thirds", "full"], "Pick how it's paid."),
  valid_until: z.union([z.literal(""), z.iso.date("Pick a date.")]),
  terms: z.string().trim().max(20000, "Keep this under 20,000 characters."),
});

export const contractSchema = z.object({
  title: z.string().trim().min(1, "Add a title.").max(200, "Keep this under 200 characters."),
  scope: z.array(z.string().trim().min(1).max(300, "Keep each line under 300 characters.")).min(1, "List at least one part of the work.").max(30, "Keep it to 30 lines or fewer."),
  price_usd: z.coerce.number().int("Use a whole number.").min(0, "Use 0 or more.").max(1_000_000, "That price is too high."),
  timeline: z.string().trim().max(200, "Keep this under 200 characters."),
  payment_plan: z.enum(["half", "thirds", "full"], "Pick how it's paid."),
  body: z.string().trim().min(1, "Write the agreement, or start a new contract to get your template back.").max(60000, "Keep this under 60,000 characters."),
});

/** The contract form sends "The work" as one line per item, and the price as typed. */
export const contractFormSchema = z.preprocess((value) => {
  const v = { ...(value as Record<string, unknown>) };
  const lines = String(v.scope ?? "")
    .split("\n")
    .map((l) => l.replace(/^[-*•]\s*/, "").trim())
    .filter(Boolean);
  return { timeline: "", ...v, price_usd: String(v.price_usd ?? "").replace(/[,$\s]/g, ""), scope: lines };
}, contractSchema);

/** The email that sends a proposal, as written in the Send dialog. */
export const documentEmailSchema = z.object({
  subject: z.string().trim().min(1, "Add a subject.").max(300, "Keep the subject under 300 characters."),
  body: z.string().trim().min(1, "Write the email.").max(20000, "Keep this under 20,000 characters."),
});

/** The proposal form sends "What they get" as one line per item. */
export const proposalFormSchema = z.preprocess((value) => {
  const v = { ...(value as Record<string, unknown>) };
  const lines = String(v.scope ?? "")
    .split("\n")
    .map((l) => l.replace(/^[-*•]\s*/, "").trim())
    .filter(Boolean);
  return { intro: "", timeline: "", valid_until: "", terms: "", ...v, scope: lines };
}, proposalSchema);

export const paymentSchema = z.object({
  label: z.string().trim().min(1, "Say what it's for.").max(200, "Keep this under 200 characters."),
  amount_usd: z.preprocess(
    (v) => (typeof v === "string" ? v.replace(/[,$\s]/g, "") : v),
    z.coerce.number().int("Use a whole number.").min(1, "Add the amount.").max(1_000_000, "That amount is too high."),
  ),
  due_on: z.union([z.literal(""), z.iso.date("Pick a date.")]).default(""),
  status: z.enum(["planned", "invoiced"], "Pick a status."),
});

/** An invoice's words and date, editable until it's paid or cancelled. */
export const invoiceSchema = z.object({
  label: z.string().trim().min(1, "Say what it's for.").max(200, "Keep this under 200 characters."),
  due_on: z.union([z.literal(""), z.iso.date("Pick a date.")]).default(""),
  notes: z.string().trim().max(5000, "Keep this under 5,000 characters."),
});

/** Marking an invoice paid: the day, an optional proof file, and whether to email the receipt. */
export const markPaidSchema = z.object({
  paid_on: z.iso.date("Pick the day it arrived."),
  email_receipt: z.preprocess((v) => v === "on" || v === true, z.boolean()),
});

export const newProposalSchema = z.object({
  package: z
    .string()
    .max(100)
    .transform((p) => (p === NONE ? "" : p)),
});

export const deliveredSchema = z.object({ on: z.iso.date("Pick the launch date.") });
