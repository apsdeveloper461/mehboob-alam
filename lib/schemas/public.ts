import { z } from "zod";
import { SIGNATURE_PATH } from "@/lib/documents/model";
import { checkbox, mustTick } from "@/lib/validation";

/**
 * Schemas for the forms visitors fill in. Shared by the browser (errors before
 * sending) and the server actions (the real check), so messages match.
 */

const words = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Keep this under ${max.toLocaleString("en-US")} characters.`);
const email = z.string().trim().min(1, "Add your email.").max(200, "That email is too long.").pipe(z.email("That email doesn't look right."));

/** People never see the "website" box, so anything in it came from a bot. Left loose so a bot gets no hint. */
const trap = { website: z.string().optional() };

export const contactSchema = z.object({
  name: words(100).min(1, "Add your name."),
  email,
  phone: words(50).default(""),
  service: words(100).default(""),
  message: words(4000).min(10, "Tell me a little more, at least 10 characters."),
  ...trap,
});
export type ContactInput = z.infer<typeof contactSchema>;

export const siteCheckSchema = z.object({
  url: z.string().trim().min(4, "Add your website address.").max(300, "That address is too long."),
  name: words(100).min(1, "Add your name."),
  email,
  business: words(200).default(""),
  consent: mustTick("Tick the box so I can send you the report."),
  ...trap,
});
export type SiteCheckInput = z.infer<typeof siteCheckSchema>;

/**
 * What a visitor had typed into a form when they left without sending it. Kept only when it holds
 * a valid email or a phone number, so there is someone to follow up with.
 */
export const unfinishedSchema = z
  .object({
    form: z.enum(["contact form", "website check"]),
    name: words(100).default(""),
    email: words(200).default(""),
    phone: words(50).default(""),
    service: words(100).default(""),
    message: words(4000).default(""),
    url: words(300).default(""),
    business: words(200).default(""),
    ...trap,
  })
  .transform((v) => ({ ...v, email: z.email().safeParse(v.email).success ? v.email.toLowerCase() : "", phone: v.phone.replace(/[^\d+]/g, "").length >= 7 ? v.phone : "" }))
  .refine((v) => v.email || v.phone, "An email or a phone number is needed.");
export type UnfinishedInput = z.infer<typeof unfinishedSchema>;

/** Accepting needs a full name and the tick; declining needs nothing. */
/** Signing a contract on its page: a typed name, the box ticked, and optionally a drawn signature. */
export const contractSignSchema = z.object({
  name: z.string().trim().min(2, "Type your full name to sign.").max(200, "Keep this under 200 characters."),
  agree: mustTick("Tick the box to sign."),
  signature: z.string().trim().max(30000, "That signature is too long. Clear it and draw it again.").regex(SIGNATURE_PATH, "Clear the signature and draw it again.").or(z.literal("")).default(""),
  fingerprint: z.string().regex(/^[0-9a-f]{64}$/, "Reload the page and try again."),
});

export const proposalAnswerSchema = z
  .object({
    choice: z.enum(["accept", "decline"]).default("accept"),
    name: z.string().trim().max(200, "Keep this under 200 characters.").default(""),
    agree: checkbox(),
  })
  .superRefine((value, ctx) => {
    if (value.choice === "decline") return;
    if (value.name.length < 2) ctx.addIssue({ code: "custom", path: ["name"], message: "Type your full name to accept." });
    if (!value.agree) ctx.addIssue({ code: "custom", path: ["agree"], message: "Tick the box to accept." });
  });

export const loginSchema = z.object({
  email: z.string().trim().min(1, "Add your email.").max(200),
  password: z.string().min(1, "Type your password.").max(200),
});

/** The second step: six digits from the authenticator app, or a recovery code such as "k7rp-2mxq". */
export const secondStepSchema = z.object({
  code: z
    .string()
    .trim()
    .min(1, "Type the code from your app.")
    .max(20)
    .regex(/^(\d{6}|[a-z0-9]{4}-?[a-z0-9]{4})$/i, "Use the 6 digits from your app, or a recovery code."),
});

/** A code from the app, to prove it is set up or to change two-step settings. */
export const appCodeSchema = z.object({
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, "Type the 6 digits from your app."),
});
