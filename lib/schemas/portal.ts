import { z } from "zod";

/**
 * Forms in /portal, and the portal switches in the admin. Shared by the pages
 * and the server actions, so both check the same rules.
 */

const text = (max: number) =>
  z.preprocess(
    (v) => (typeof v === "string" ? v : ""),
    z
      .string()
      .trim()
      .max(max, `Keep this under ${max.toLocaleString("en-US")} characters.`),
  );

/** A website with or without https:// in front. */
const website = z.preprocess(
  (v) => {
    const s = typeof v === "string" ? v.trim() : "";
    return s && !/^https?:\/\//i.test(s) ? `https://${s}` : s;
  },
  z.union([z.literal(""), z.url({ protocol: /^https?$/, message: "That website doesn't look right." }).max(500, "Keep this under 500 characters.")]),
);

export const portalEmailSchema = z.object({
  email: z.preprocess((v) => (typeof v === "string" ? v.trim().toLowerCase() : v), z.email("Type the email address you work with me on.").max(200)),
});

/** A lead a partner sends, from the portal form or their own CRM. */
export const partnerLeadSchema = z
  .object({
    name: z.preprocess((v) => (typeof v === "string" ? v : ""), z.string().trim().min(1, "Add their name.").max(200, "Keep this under 200 characters.")),
    business: text(200),
    email: z.preprocess((v) => (typeof v === "string" ? v.trim() : ""), z.union([z.literal(""), z.email("That email doesn't look right.").max(200)])),
    phone: text(50),
    link: website,
    country: text(80),
    note: text(1000),
  })
  .refine((v) => v.email || v.phone || v.link, { message: "Add an email, phone or website, so they can be reached.", path: ["email"] });
export type PartnerLeadInput = z.infer<typeof partnerLeadSchema>;

/** A link on a client's project: the live site, a shared folder, a design file. */
export const projectLinkSchema = z.object({
  label: z.preprocess((v) => (typeof v === "string" ? v : ""), z.string().trim().min(1, "Say what the link is.").max(120, "Keep this under 120 characters.")),
  url: z.preprocess((v) => (typeof v === "string" ? v.trim() : ""), z.url({ protocol: /^https?$/, message: "Start the link with https://" }).max(1000)),
});
export type ProjectLinkInput = z.infer<typeof projectLinkSchema>;

/* ------------------------------------------------------------ Salespeople */

export const salesNoteSchema = z.object({
  kind: z.enum(["note", "call", "message", "email"]),
  body: z.preprocess((v) => (typeof v === "string" ? v : ""), z.string().trim().min(1, "Write what happened.").max(2000, "Keep this under 2,000 characters.")),
});

export const nextStepSchema = z.object({
  next_step: text(300),
  next_step_on: z.preprocess((v) => (typeof v === "string" ? v : ""), z.union([z.literal(""), z.iso.date("Pick a date.")])),
});

export const stageMoveSchema = z.object({
  stage: z.enum(["new", "contacted", "replied", "call_booked", "proposal_sent", "won", "lost"]),
  lost_reason: text(300),
});

/* ------------------------------------------------------------- Developers */

/** Marking a job delivered, with a link to what was delivered if there is one. */
export const deliverSchema = z
  .object({
    label: text(120),
    url: z.preprocess((v) => (typeof v === "string" ? v.trim() : ""), z.union([z.literal(""), z.url({ protocol: /^https?$/, message: "Start the link with https://" }).max(1000)])),
  })
  .refine((v) => !v.url || v.label, { message: "Say what the link is.", path: ["label"] });
