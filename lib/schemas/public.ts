import { z } from "zod";
import { checkbox, mustTick } from "@/lib/validation";

/**
 * Schemas for the forms visitors fill in. Shared by the browser (errors before
 * sending) and the server actions (the real check), so messages match.
 */

const words = (max: number) => z.string().trim().max(max, `Keep this under ${max.toLocaleString("en-US")} characters.`);
const email = z.string().trim().min(1, "Add your email.").max(200, "That email is too long.").pipe(z.email("That email doesn't look right."));

/** People never see the "website" box, so anything in it came from a bot. Left loose so a bot gets no hint. */
const trap = { website: z.string().optional() };

export const contactSchema = z.object({
  name: words(100).min(1, "Add your name."),
  email,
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

/** Accepting needs a full name and the tick; declining needs nothing. */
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
