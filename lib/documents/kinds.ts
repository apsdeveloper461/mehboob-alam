import { z } from "zod";
import { formatDay, todayHere } from "@/lib/crm/schema";
import { SITE_URL } from "@/lib/site";
import { money } from "@/lib/crm/money";
import { PLAN_LABEL, usd, type ContractDoc, type InvoiceDoc, type Payee, type PayMethod, type PayoutDoc, type ProposalDoc } from "./model";
import type { Values } from "./fill";

/**
 * The document templates you edit at Admin → Templates: the words each new document starts from.
 * One of each; saved together in the CRM settings ("document_templates"). Each lists the
 * placeholders it understands, with made-up client details for the preview. Safe in the browser.
 */

export type TemplateKey =
  | "proposal_intro"
  | "proposal_terms"
  | "proposal_email"
  | "contract_body"
  | "contract_email"
  | "contract_signed_email"
  | "invoice_notes"
  | "invoice_email"
  | "receipt_note"
  | "receipt_email"
  | "payout_note"
  | "payout_email";
export type Template = { subject: string; body: string };

type Kind = {
  doc: "proposal" | "contract" | "invoice" | "payout";
  label: string;
  description: string;
  /** Emails have a subject line; document parts don't. */
  email: boolean;
  /** Sent on its own when something happens, so there's no chance to change it first. */
  automatic?: boolean;
  /** Shown under the editor, when the usual line doesn't fit. */
  help?: string;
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

const CONTRACT_FIELDS = [
  ["first_name", "Their first name"],
  ["client", "Their full name"],
  ["business", "Their business"],
  ["client_email", "Their email address"],
  ["title", "The contract's title"],
  ["price", "The price"],
  ["payment_plan", "How it's paid"],
  ["timeline", "How long it takes"],
  ["today", "Today's date"],
  ["my_name", "Your name"],
] as const;

const INVOICE_FIELDS = [
  ["first_name", "Their first name"],
  ["client", "Their full name"],
  ["business", "Their business"],
  ["invoice_no", "The invoice number"],
  ["title", "The project it's for"],
  ["line", "What this payment is, like First half"],
  ["amount", "The amount"],
  ["issued_on", "The invoice date"],
  ["due_date", "The day it's due"],
  ["my_name", "Your name"],
] as const;

const RECEIPT_FIELDS = [...INVOICE_FIELDS, ["paid_on", "The day it was paid"]] as const;

const PAYOUT_FIELDS = [
  ["first_name", "Their first name"],
  ["name", "Their full name"],
  ["receipt_no", "The receipt number"],
  ["amount", "The amount you paid"],
  ["paid_on", "The day you paid"],
  ["method", "How you paid, like Wise"],
  ["still_owed", "What you still owe them after it"],
  ["my_name", "Your name"],
] as const;

/** The starting service agreement. The governing law is left for you to fill in. */
const CONTRACT_START = `This agreement is between {{my_name}} ("I", "me") and {{client}} ("you"), for {{title}}. It starts when you sign it.

## The work
I'll deliver the work listed above in about {{timeline}}, starting once the first payment arrives. Anything not on that list is extra: I'll tell you the price, and we agree on it in writing before I start.

## What you provide
- The content, logins and access I need, within a few days of my asking
- One person who can answer questions and approve the work
- Feedback within 5 working days of each review

If something I need arrives late, the timeline moves by the same amount.

## Changes
Two rounds of changes are included at each review. Bigger changes, or changes after you've approved the work, are priced and agreed in writing first.

## Payment
The price is {{price}}, paid {{payment_plan}}. Each invoice is due within 7 days. If a payment is more than 14 days late, I may pause the work until it arrives.

## Ownership
Once everything is paid, you own the finished work: the code, the design and the accounts made for it. I keep my own tools and know-how, and I may show the finished work in my portfolio unless you ask me not to.

## Confidentiality
We both keep the other's private information private, during the work and after it ends.

## Warranty and limits
For 30 days after delivery, I fix bugs in the work I delivered at no charge. I'm not responsible for problems caused by changes others make, or by outside services. My total liability under this agreement is limited to the amount you've paid me.

## Ending the agreement
Either of us can end this agreement with 14 days' notice in writing. You pay for the work done up to then, and receive it once it's paid.

## General
- This agreement, with the work and price above, is the whole agreement between us. Changes are made in writing; email counts.
- The laws of [add your country or state] apply to this agreement.
- Signing on this page counts the same as signing on paper.`;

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
  contract_body: {
    doc: "contract",
    label: "Contract: the agreement",
    description: "The words of every new contract, after the work and the price. Fill in the governing law in square brackets once, and have a lawyer read it: this starting text isn't legal advice.",
    email: false,
    fields: CONTRACT_FIELDS,
    start: { subject: "", body: CONTRACT_START },
  },
  contract_email: {
    doc: "contract",
    label: "Contract: the email that sends it",
    description: "Sent with the PDF attached when you press Send on a contract. The button opens the page where they sign.",
    email: true,
    fields: [...CONTRACT_FIELDS, ["link", "The link to sign it"]],
    start: {
      subject: "Your agreement to sign: {{title}}",
      body: "Hi {{first_name}},\n\nHere is our agreement for {{title}}: the work, the price and how we'll work together. It takes a few minutes to read and sign online, and the PDF is attached.\n\n[Read and sign]({{link}})\n\nIf anything should change, just reply to this email.",
    },
  },
  contract_signed_email: {
    doc: "contract",
    label: "Contract: the email after they sign",
    description: "Sent to them straight after they sign, with the signed PDF attached. You get a copy too.",
    email: true,
    fields: [...CONTRACT_FIELDS, ["link", "The link to the signed agreement"]],
    start: {
      subject: "Signed: {{title}}",
      body: "Hi {{first_name}},\n\nThank you for signing. Your signed copy is attached, and it stays on this page too:\n\n[See the signed agreement]({{link}})\n\nI'll be in touch about the next steps.",
    },
    automatic: true,
  },
  invoice_notes: {
    doc: "invoice",
    label: "Invoice: notes",
    description: "Shown on every new invoice, after the amount and how to pay. How to pay comes from your payment methods, in Settings → Money settings.",
    email: false,
    fields: INVOICE_FIELDS,
    start: {
      subject: "",
      body: "Thank you for your business. Please pay by {{due_date}}, and put **{{invoice_no}}** in the payment reference so I can match it.\n\nWhen it's paid, press **I've paid** on the invoice page and I'll confirm it.",
    },
  },
  invoice_email: {
    doc: "invoice",
    label: "Invoice: the email that sends it",
    description: "Sent with the PDF attached when you press Send on an invoice. The button opens the invoice page, which shows how to pay.",
    email: true,
    fields: [...INVOICE_FIELDS, ["link", "The link to the invoice"]],
    start: {
      subject: "Invoice {{invoice_no}}: {{amount}} for {{title}}",
      body: "Hi {{first_name}},\n\nHere is invoice {{invoice_no}} for {{title}} ({{line}}): {{amount}}, due by {{due_date}}. The PDF is attached, and the page shows how to pay.\n\n[See the invoice]({{link}})\n\nThank you!",
    },
  },
  receipt_note: {
    doc: "invoice",
    label: "Receipt: note",
    description: "Shown on an invoice once it's paid, when the same page and PDF become their receipt.",
    email: false,
    fields: RECEIPT_FIELDS,
    start: { subject: "", body: "Thank you: your payment of {{amount}} ({{line}}) arrived on {{paid_on}}. Nothing more is owed on this invoice." },
    help: "Shown on every paid invoice, the client's receipt.",
  },
  receipt_email: {
    doc: "invoice",
    label: "Receipt: the email after they pay",
    description: 'Sent to them when you mark an invoice paid and leave "Email them the receipt" on, with the receipt PDF attached.',
    email: true,
    fields: [...RECEIPT_FIELDS, ["link", "The link to the receipt"]],
    start: {
      subject: "Payment received: {{invoice_no}}",
      body: "Hi {{first_name}},\n\nThank you: your payment of {{amount}} for {{title}} ({{line}}) arrived on {{paid_on}}. Your receipt is attached, and it stays on this page:\n\n[See the receipt]({{link}})",
    },
    automatic: true,
  },
  payout_note: {
    doc: "payout",
    label: "Payout receipt: note",
    description: "Shown on the receipt for every payout to your team and partners, after the amount and their balance.",
    email: false,
    fields: PAYOUT_FIELDS,
    start: { subject: "", body: "Thank you for your work. This confirms I sent you {{amount}} on {{paid_on}}. Keep it for your records." },
    help: "Shown on every payout receipt.",
  },
  payout_email: {
    doc: "payout",
    label: "Payout receipt: the email that sends it",
    description: 'Sent to them when you record a payout and leave "Email them the receipt" on, with the receipt PDF and your proof of payment attached.',
    email: true,
    fields: [...PAYOUT_FIELDS, ["link", "The link to the receipt"]],
    start: {
      subject: "Payment sent: {{amount}} ({{receipt_no}})",
      body: "Hi {{first_name}},\n\nI've sent you {{amount}} on {{paid_on}}. Your receipt is attached, and it stays on this page:\n\n[See the receipt]({{link}})\n\nThank you for your work.",
    },
    automatic: true,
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

export function sampleContract(body: string): ContractDoc {
  const p = sampleProposal("", "");
  return {
    title: p.title,
    scope: p.scope,
    price_usd: p.price_usd,
    payment_plan: p.payment_plan,
    timeline: p.timeline,
    body,
    status: "sent",
    owner_name: "",
    client_name: SAMPLE_CLIENT.name,
    client_business: SAMPLE_CLIENT.business,
    client_email: SAMPLE_CLIENT.email,
    created_at: new Date().toISOString(),
    sent_at: new Date().toISOString(),
    signed_at: null,
    signer_name: "",
    signer_ip: "",
    signer_agent: "",
    signature: "",
    fingerprint: "",
  };
}

/** The values a contract's placeholders fill with. */
export function contractValues(
  c: Pick<ContractDoc, "title" | "price_usd" | "payment_plan" | "timeline">,
  client: { name: string; business: string; email: string },
  extra: { myName: string; link?: string; today?: string },
): Values {
  return {
    first_name: client.name.trim().split(/\s+/)[0] ?? "",
    client: client.name,
    business: client.business,
    client_email: client.email,
    title: c.title,
    price: usd(c.price_usd),
    payment_plan: PLAN_LABEL[c.payment_plan].toLowerCase(),
    timeline: c.timeline,
    today: formatDay(extra.today ?? todayHere()),
    my_name: extra.myName,
    link: extra.link ?? "",
  };
}

export const sampleContractValues = (myName: string): Values => contractValues(sampleContract(""), SAMPLE_CLIENT, { myName, link: `${SITE_URL}/contract/sample` });

/** A sample invoice, or its receipt once paid. */
export function sampleInvoice(paid = false): InvoiceDoc {
  const today = todayHere();
  return {
    invoice_no: `INV-${today.slice(0, 4)}-0001`,
    label: "First half, to start",
    amount_usd: 1200,
    status: paid ? "paid" : "invoiced",
    issued_on: today,
    due_on: inDays(7),
    paid_on: paid ? today : null,
    created_at: new Date().toISOString(),
  };
}

export const SAMPLE_TITLE = "Clinic website for Bright Smile Clinic";

/** Shown in previews when no payment method has its words yet. */
export const SAMPLE_METHODS: PayMethod[] = [
  { name: "Your payment method", instructions: "How a client pays you, in your own words. Add it to each payment method in Settings → Money settings.", pay_link: "" },
];

/** The values an invoice's or receipt's placeholders fill with. */
export function invoiceValues(
  p: Pick<InvoiceDoc, "invoice_no" | "label" | "amount_usd" | "issued_on" | "due_on" | "paid_on" | "created_at">,
  client: { name: string; business: string },
  extra: { myName: string; title: string; link?: string },
): Values {
  return {
    first_name: client.name.trim().split(/\s+/)[0] ?? "",
    client: client.name,
    business: client.business,
    invoice_no: p.invoice_no ?? "the invoice number",
    title: extra.title || p.label,
    line: p.label,
    amount: usd(p.amount_usd),
    issued_on: formatDay(p.issued_on ?? p.created_at.slice(0, 10)),
    due_date: p.due_on ? formatDay(p.due_on) : "",
    paid_on: p.paid_on ? formatDay(p.paid_on) : "",
    my_name: extra.myName,
    link: extra.link ?? "",
  };
}

export const sampleInvoiceValues = (myName: string, paid = false): Values => invoiceValues(sampleInvoice(paid), SAMPLE_CLIENT, { myName, title: SAMPLE_TITLE, link: `${SITE_URL}/invoice/sample` });

/** A made-up partner for the payout previews. */
export const SAMPLE_PAYEE: Payee = { name: "Ali Raza", email: "ali@example.com", role: "Partner" };

export function samplePayout(): PayoutDoc {
  const today = todayHere();
  return {
    receipt_no: `PAY-${today.slice(0, 4)}-0001`,
    amount_cents: 45_000,
    paid_on: today,
    method: "Wise",
    owed_before_cents: 60_000,
    owed_after_cents: 15_000,
    ahead_cents: 0,
    covers: [
      { label: "Clinic website for Bright Smile Clinic: brought the client", cents: 30_000 },
      { label: "Booking app for Ali Dental: brought the client", cents: 15_000 },
    ],
  };
}

/** The values a payout receipt's placeholders fill with. */
export function payoutValues(p: Pick<PayoutDoc, "receipt_no" | "amount_cents" | "paid_on" | "method" | "owed_after_cents">, payee: Pick<Payee, "name">, extra: { myName: string; link?: string }): Values {
  return {
    first_name: payee.name.trim().split(/\s+/)[0] ?? "",
    name: payee.name,
    receipt_no: p.receipt_no ?? "the receipt number",
    amount: money(p.amount_cents),
    paid_on: formatDay(p.paid_on),
    method: p.method,
    still_owed: money(p.owed_after_cents ?? 0),
    my_name: extra.myName,
    link: extra.link ?? "",
  };
}
export const samplePayoutValues = (myName: string): Values => payoutValues(samplePayout(), SAMPLE_PAYEE, { myName, link: `${SITE_URL}/payout/sample` });
