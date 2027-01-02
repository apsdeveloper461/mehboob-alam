import { z } from "zod";
import { formatDay, todayHere } from "@/lib/crm/schema";
import { SITE_URL } from "@/lib/site";
import { PLAN_LABEL, usd, type ProposalDoc } from "./model";
import type { Values } from "./fill";

/**
 * The document templates you edit at Admin → Templates: the words each new document starts from.
 * One of each; saved together in the CRM settings ("document_templates"). Each lists the
 * placeholders it understands, with made-up client details for the preview. Safe in the browser.
 */

export type TemplateKey = "proposal_intro" | "proposal_terms" | "proposal_email";
export type Template = { subject: string; body: string };

type Kind = {
  doc: "proposal";
  label: string;
  description: string;
  /** Emails have a subject line; document parts don't. */
  email: boolean;
  fields: readonly (readonly [string, string])[];
  start: Template;
};

const PROPOSAL_FIELDS = [
  ["first_name", "Their first name"],
  ["client", "Their full name"],
  ["business", "Their business"],
  ["title", "The proposal's title"],
  ["package", "The package it started from"],
  ["package_summary", "What the package gives, from your prices page"],
  ["price", "The price"],
  ["payment_plan", "How it's paid"],
  ["timeline", "How long it takes"],
  ["valid_until", "The last day it's open"],
  ["my_name", "Your name"],
] as const;

export const TEMPLATES: Record<TemplateKey, Kind> = {
  proposal_intro: {
    doc: "proposal",
    label: "Proposal: opening",
    description: "The first words of every new proposal, before the list of what they get and the price.",
    email: false,
    fields: PROPOSAL_FIELDS,
    start: { subject: "", body: "{{first_name}}, thanks for the call. Here is what I'll build, by when and for how much.\n\n{{package_summary}}" },
  },
  proposal_terms: {
    doc: "proposal",
    label: "Proposal: terms",
    description: "Shown after the price on every new proposal. Headings and lists work here.",
    email: false,
    fields: PROPOSAL_FIELDS,
    start: {
      subject: "",
      body: "## Good to know\n- You own the code, the design and the accounts once it's paid for in full.\n- Invoices come by email. Nothing is charged on the proposal page.\n- Prices are in US dollars.",
    },
  },
  proposal_email: {
    doc: "proposal",
    label: "Proposal: the email that sends it",
    description: "Sent with the PDF attached when you press Send on a proposal. It goes out in your email look.",
    email: true,
    fields: [...PROPOSAL_FIELDS, ["link", "The link to the proposal page"]],
    start: {
      subject: "Your proposal: {{title}}",
      body: "Hi {{first_name}},\n\nHere is the proposal for {{title}}: what I'll build, by when and for how much. The PDF is attached as well.\n\n[Open the proposal]({{link}})\n\nYou can accept it on that page when you're ready. If anything should change, just reply to this email.",
    },
  },
};

export const TEMPLATE_KEYS = Object.keys(TEMPLATES) as TemplateKey[];

export const templateSchema = z.object({
  key: z.enum(TEMPLATE_KEYS as [TemplateKey, ...TemplateKey[]]),
  subject: z.string().trim().max(300, "Keep the subject under 300 characters."),
  body: z.string().trim().min(1, "Write something, or press Start again to use the starting text.").max(20000, "Keep this under 20,000 characters."),
});

/** Saved templates, with the starting text for any never saved. */
export function readTemplates(value: unknown): Record<TemplateKey, Template> {
  const saved = value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  return Object.fromEntries(
    TEMPLATE_KEYS.map((key) => {
      const s = saved[key] as Partial<Template> | undefined;
      const body = typeof s?.body === "string" && s.body.trim() ? s.body : TEMPLATES[key].start.body;
      const subject = typeof s?.subject === "string" && s.subject.trim() ? s.subject : TEMPLATES[key].start.subject;
      return [key, { subject, body }];
    }),
  ) as Record<TemplateKey, Template>;
}

/* ------------------------------------------------------------- Samples */

const inDays = (n: number) => todayHere(new Date(Date.now() + n * 86_400_000));

/** Made-up client details for every preview. */
export const SAMPLE_CLIENT = { name: "Sarah Khan", business: "Bright Smile Clinic", email: "sarah@brightsmile.example" };

export function sampleProposal(intro: string, terms: string): ProposalDoc {
  const now = new Date().toISOString();
  return {
    title: "Clinic website for Bright Smile Clinic",
    intro,
    scope: ["A fast website with your services, team and prices", "Online booking linked to your calendar", "Google reviews shown on the home page", "Set up on your own domain and hosting"],
    price_usd: 2400,
    timeline: "3 weeks",
    payment_plan: "half",
    valid_until: inDays(14),
    terms,
    status: "sent",
    created_at: now,
    sent_at: now,
    accepted_at: null,
    accepted_name: "",
  };
}

/** The values a proposal's placeholders fill with. */
export function proposalValues(
  p: Pick<ProposalDoc, "title" | "price_usd" | "payment_plan" | "timeline" | "valid_until">,
  client: { name: string; business: string },
  extra: { myName: string; package?: string; packageSummary?: string; link?: string },
): Values {
  return {
    first_name: client.name.trim().split(/\s+/)[0] ?? "",
    client: client.name,
    business: client.business,
    title: p.title,
    package: extra.package ?? "",
    package_summary: extra.packageSummary ?? "",
    price: usd(p.price_usd),
    payment_plan: PLAN_LABEL[p.payment_plan].toLowerCase(),
    timeline: p.timeline,
    valid_until: p.valid_until ? formatDay(p.valid_until) : "",
    my_name: extra.myName,
    link: extra.link ?? "",
  };
}

export const sampleValues = (myName: string): Values =>
  proposalValues(sampleProposal("", ""), SAMPLE_CLIENT, {
    myName,
    package: "Clinic website",
    packageSummary: "A clear, fast website that turns visitors into booked appointments.",
    link: `${SITE_URL}/proposal/sample`,
  });
