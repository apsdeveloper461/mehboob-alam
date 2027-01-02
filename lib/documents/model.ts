import { money, type Cover } from "@/lib/crm/money";
import { formatDay } from "@/lib/crm/schema";
import { toBlocks, runs, type Block, type Run } from "./format";

/**
 * One document, described once and drawn twice: as the web page (and the admin preview) by
 * components/documents/sheet.tsx, and as the PDF by lib/documents/pdf.tsx. Building the model
 * in one place is what keeps the page, the preview and the PDF the same. Safe in the browser.
 */

export type DocKind = "proposal" | "contract" | "invoice" | "receipt";

export type DocSection =
  | { type: "text"; heading?: string; blocks: Block[] }
  | { type: "checklist"; heading: string; items: Run[][] }
  | { type: "price"; heading: string; label: string; total: string; detail: string[]; lines: [string, string][] }
  | { type: "facts"; heading?: string; rows: [string, string][] }
  | { type: "signatures"; heading: string; parties: Signer[] };

/** One side of a contract's signatures. `drawn` is the path of a signature drawn on the page. */
export type Signer = { role: string; name: string; lines: string[]; signed: boolean; drawn?: string };

export type Stamp = { text: string; tone: "good" | "due" | "late" | "void" };

export type DocModel = {
  kind: DocKind;
  /** The small word above the title: Proposal, Invoice, … */
  label: string;
  title: string;
  /** Invoice or receipt number. */
  number?: string;
  /** Who it's for: their name first, then their business and contact lines. */
  to: { heading: string; name: string; lines: string[] };
  /** Dates and the like, shown beside who it's for. */
  facts: [string, string][];
  sections: DocSection[];
  stamp?: Stamp;
};

export const usd = (n: number) => `$${Math.round(n).toLocaleString("en-US")}`;

/* ------------------------------------------------------------ Proposals */

export type PaymentPlan = "half" | "thirds" | "full";
export const PLAN_LABEL: Record<PaymentPlan, string> = { half: "Half to start, half on delivery", thirds: "Three equal parts as it grows", full: "In full to start" };

export function paymentParts(price: number, plan: PaymentPlan) {
  if (plan === "full") return [{ label: "Full payment", amount: price }];
  if (plan === "half")
    return [
      { label: "First half, to start", amount: Math.round(price / 2) },
      { label: "Second half, on delivery", amount: price - Math.round(price / 2) },
    ];
  const part = Math.round(price / 3);
  return [
    { label: "First part, to start", amount: part },
    { label: "Second part, halfway", amount: part },
    { label: "Last part, on delivery", amount: price - 2 * part },
  ];
}

export type ProposalDoc = {
  title: string;
  intro: string;
  scope: string[];
  price_usd: number;
  timeline: string;
  payment_plan: PaymentPlan;
  valid_until: string | null;
  terms: string;
  status: "draft" | "sent" | "accepted" | "declined" | "withdrawn";
  created_at: string;
  sent_at: string | null;
  accepted_at: string | null;
  accepted_name: string;
};

export type Client = { name: string; business: string; email: string };

/** A proposal that is still open but past its date. */
export const proposalExpired = (p: Pick<ProposalDoc, "status" | "valid_until">, today: string) => p.status === "sent" && Boolean(p.valid_until) && p.valid_until! < today;

export function proposalModel(p: ProposalDoc, client: Client, today: string): DocModel {
  const parts = paymentParts(p.price_usd, p.payment_plan);
  const issued = (p.sent_at ?? p.created_at).slice(0, 10);
  const stamp: Stamp | undefined =
    p.status === "accepted"
      ? { text: `Accepted${p.accepted_name ? ` by ${p.accepted_name}` : ""}${p.accepted_at ? ` on ${formatDay(p.accepted_at.slice(0, 10))}` : ""}`, tone: "good" }
      : p.status === "declined"
        ? { text: "Declined", tone: "void" }
        : p.status === "withdrawn"
          ? { text: "Withdrawn", tone: "void" }
          : proposalExpired(p, today)
            ? { text: `Ended ${formatDay(p.valid_until!)}`, tone: "late" }
            : p.status === "draft"
              ? { text: "Draft, not sent yet", tone: "due" }
              : undefined;
  const sections: DocSection[] = [];
  if (p.intro.trim()) sections.push({ type: "text", blocks: toBlocks(p.intro) });
  const scope = p.scope.map((s) => s.trim()).filter(Boolean);
  if (scope.length) sections.push({ type: "checklist", heading: "What you get", items: scope.map(runs) });
  sections.push({
    type: "price",
    heading: "Price and payments",
    label: "Fixed price",
    total: usd(p.price_usd),
    detail: [p.timeline ? `Ready in ${p.timeline}` : "", PLAN_LABEL[p.payment_plan]].filter(Boolean),
    lines: parts.map((part) => [part.label, usd(part.amount)]),
  });
  if (p.terms.trim()) sections.push({ type: "text", blocks: toBlocks(p.terms) });
  return {
    kind: "proposal",
    label: "Proposal",
    title: p.title,
    to: { heading: "Prepared for", name: client.name, lines: [client.business, client.email].filter(Boolean) },
    facts: [["Date", formatDay(issued)], ...(p.valid_until ? ([["Open until", formatDay(p.valid_until)]] as [string, string][]) : [])],
    sections,
    stamp,
  };
}

export type ProposalState = "draft" | "sent" | "opened" | "accepted" | "declined" | "ended" | "withdrawn";
export const PROPOSAL_STATES: [ProposalState, string][] = [
  ["draft", "Draft"],
  ["sent", "Sent, not opened"],
  ["opened", "Opened"],
  ["accepted", "Accepted"],
  ["declined", "Declined"],
  ["ended", "Ended"],
  ["withdrawn", "Withdrawn"],
];

/** Where a proposal stands, the way the lists show it: an open one they've read is "Opened". */
export function proposalState(p: Pick<ProposalDoc, "status" | "valid_until"> & { viewed_at: string | null }, today: string): ProposalState {
  if (p.status !== "sent") return p.status;
  if (proposalExpired(p, today)) return "ended";
  return p.viewed_at ? "opened" : "sent";
}

/**
 * The sections on each PDF page. A page break in the text starts a new page of its own:
 * react-pdf only follows a break inside a box that already runs onto the next page, so a
 * break nested in a short section would be skipped.
 */
export function pdfPages(sections: DocSection[]): DocSection[][] {
  const pages: DocSection[][] = [[]];
  for (const s of sections) {
    if (s.type !== "text") {
      pages[pages.length - 1].push(s);
      continue;
    }
    let heading = s.heading;
    let chunk: Block[] = [];
    const flush = () => {
      if (heading || chunk.length) pages[pages.length - 1].push({ type: "text", heading, blocks: chunk });
      heading = undefined;
      chunk = [];
    };
    for (const b of s.blocks) {
      if (b.kind !== "break") chunk.push(b);
      else {
        flush();
        pages.push([]);
      }
    }
    flush();
  }
  return pages;
}

/* ------------------------------------------------------------ Contracts */

export type ContractStatus = "draft" | "sent" | "signed" | "void";

export type ContractDoc = {
  title: string;
  scope: string[];
  price_usd: number;
  payment_plan: PaymentPlan;
  timeline: string;
  body: string;
  status: ContractStatus;
  owner_name: string;
  client_name: string;
  client_business: string;
  client_email: string;
  created_at: string;
  sent_at: string | null;
  signed_at: string | null;
  signer_name: string;
  signer_ip: string;
  signer_agent: string;
  signature: string;
  fingerprint: string;
};

/** The box a signature is drawn in, on the page and in the PDF. */
export const SIGNATURE_BOX = { width: 600, height: 200 } as const;

/** A drawn signature: straight strokes inside the box, nothing else. */
export const SIGNATURE_PATH = /^(?:[ML]\d{1,3}(?:\.\d)? \d{1,3}(?:\.\d)?)(?: [ML]\d{1,3}(?:\.\d)? \d{1,3}(?:\.\d)?)*$/;

/** Once it's sent, the parties are the ones it was sent to; before that, the lead as it is now. */
export function contractParties(c: Pick<ContractDoc, "status" | "owner_name" | "client_name" | "client_business" | "client_email">, client: Client, myName: string) {
  const frozen = c.status !== "draft";
  return {
    owner: frozen && c.owner_name ? c.owner_name : myName,
    client: frozen ? { name: c.client_name, business: c.client_business, email: c.client_email } : client,
  };
}

/**
 * The exact words of a contract as one text: what the fingerprint is taken from. Any change to
 * the parties, the work, the price or the agreement changes it.
 */
export function contractText(c: Pick<ContractDoc, "title" | "scope" | "price_usd" | "payment_plan" | "timeline" | "body">, parties: { owner: string; client: Pick<Client, "name" | "business"> }) {
  return [
    `Title: ${c.title.trim()}`,
    `Between: ${parties.owner.trim()} and ${[parties.client.name.trim(), parties.client.business.trim()].filter(Boolean).join(", ")}`,
    "The work:",
    ...c.scope.map((s) => `- ${s.trim()}`),
    `Price: ${usd(c.price_usd)}, ${PLAN_LABEL[c.payment_plan].toLowerCase()}`,
    `Timeline: ${c.timeline.trim()}`,
    "",
    c.body.replace(/\r\n?/g, "\n").trim(),
  ].join("\n");
}

/** Parts of the text still to fill in, written like [add your country or state]. */
export const unfilledParts = (text: string) => [...new Set(text.match(/\[add [^\]\n]{1,80}\]/gi) ?? [])];

/** A fingerprint in groups of eight, so it reads (and wraps) easily. */
export const groupedFingerprint = (hex: string) => hex.match(/.{1,8}/g)?.join(" ") ?? "";

const timeUtc = (iso: string) => `${formatDay(iso.slice(0, 10))}, ${iso.slice(11, 16)} UTC`;

export function contractModel(c: ContractDoc, client: Client, myName: string, today: string): DocModel {
  const parts = paymentParts(c.price_usd, c.payment_plan);
  const { owner, client: party } = contractParties(c, client, myName);
  const signed = c.status === "signed" && Boolean(c.signed_at);
  const stamp: Stamp | undefined = signed
    ? { text: `Signed by ${c.signer_name} on ${formatDay(c.signed_at!.slice(0, 10))}`, tone: "good" }
    : c.status === "void"
      ? { text: "Void: no longer in force", tone: "void" }
      : c.status === "draft"
        ? { text: "Draft, not sent yet", tone: "due" }
        : { text: "Waiting for your signature", tone: "due" };
  const sections: DocSection[] = [];
  const scope = c.scope.map((s) => s.trim()).filter(Boolean);
  if (scope.length) sections.push({ type: "checklist", heading: "The work", items: scope.map(runs) });
  sections.push({
    type: "price",
    heading: "Price and payments",
    label: "Fixed price",
    total: usd(c.price_usd),
    detail: [c.timeline ? `Ready in ${c.timeline}` : "", PLAN_LABEL[c.payment_plan]].filter(Boolean),
    lines: parts.map((part) => [part.label, usd(part.amount)]),
  });
  if (c.body.trim()) sections.push({ type: "text", blocks: toBlocks(c.body) });
  const sentOn = c.sent_at ? formatDay(c.sent_at.slice(0, 10)) : "";
  sections.push({
    type: "signatures",
    heading: "Signatures",
    parties: [
      { role: "Service provider", name: owner, lines: sentOn ? [`Signed when sent, ${sentOn}`] : ["Signs when it's sent"], signed: Boolean(c.sent_at) },
      {
        role: "Client",
        name: signed ? c.signer_name : party.name,
        lines: signed ? [party.business, `Signed ${formatDay(c.signed_at!.slice(0, 10))}`].filter(Boolean) : [party.business, "Not signed yet"].filter(Boolean),
        signed,
        ...(signed && c.signature ? { drawn: c.signature } : {}),
      },
    ],
  });
  if (signed)
    sections.push({
      type: "facts",
      heading: "Signature record",
      rows: [
        ["Signed by", c.signer_name],
        ...(c.client_email ? ([["Sent to", c.client_email]] as [string, string][]) : []),
        ["Signed at", timeUtc(c.signed_at!)],
        ...(c.signer_ip ? ([["IP address", c.signer_ip]] as [string, string][]) : []),
        ...(c.signer_agent ? ([["Browser", c.signer_agent.slice(0, 120)]] as [string, string][]) : []),
        ["Fingerprint (SHA-256)", groupedFingerprint(c.fingerprint)],
      ],
    });
  return {
    kind: "contract",
    label: "Service agreement",
    title: c.title,
    to: { heading: "Client", name: party.name, lines: [party.business, party.email].filter(Boolean) },
    facts: [
      ["Date", formatDay((c.sent_at ?? (c.status === "draft" ? `${today}T00:00:00Z` : c.created_at)).slice(0, 10))],
      ...(signed ? ([["Signed", formatDay(c.signed_at!.slice(0, 10))]] as [string, string][]) : []),
    ],
    sections,
    stamp,
  };
}

export type ContractState = "draft" | "sent" | "opened" | "signed" | "void";
export const CONTRACT_STATES: [ContractState, string][] = [
  ["draft", "Draft"],
  ["sent", "Sent, not opened"],
  ["opened", "Opened, not signed"],
  ["signed", "Signed"],
  ["void", "Void"],
];

export function contractState(c: { status: ContractStatus; viewed_at: string | null }): ContractState {
  if (c.status !== "sent") return c.status;
  return c.viewed_at ? "opened" : "sent";
}

/** Sent but not signed for this many days: it gets a reminder and shows as needing a nudge. */
export const UNSIGNED_DAYS = 3;
export const waitingTooLong = (c: { status: ContractStatus; sent_at: string | null }, now = Date.now()) =>
  c.status === "sent" && Boolean(c.sent_at) && now - Date.parse(c.sent_at!) > UNSIGNED_DAYS * 86_400_000;

/* ------------------------------------------------------------- Invoices */

/** A payment as an invoice. Once paid, the same document is the client's receipt. */
export type InvoiceDoc = {
  invoice_no: string | null;
  label: string;
  amount_usd: number;
  status: "planned" | "invoiced" | "paid" | "cancelled";
  issued_on: string | null;
  due_on: string | null;
  paid_on: string | null;
  created_at: string;
};

/** How a client pays by one of your payment methods, in your own words. */
export type PayMethod = { name: string; instructions: string; pay_link: string };

/** Invoiced, not paid, and past its due date. */
export const invoiceLate = (p: Pick<InvoiceDoc, "status" | "due_on">, today: string) => p.status === "invoiced" && Boolean(p.due_on) && p.due_on! < today;

/** "How to pay": each method's words and pay button. With none set up, they're asked to reply. */
export function howToPay(methods: PayMethod[]): Block[] {
  const ready = methods.filter((m) => m.instructions.trim() || m.pay_link);
  if (!ready.length) return [{ kind: "p", runs: runs("Reply to my email and I'll send the payment details.") }];
  return ready.flatMap((m): Block[] => [
    { kind: "heading", level: 3, text: m.name },
    ...(m.instructions.trim() ? toBlocks(m.instructions) : []),
    ...(m.pay_link ? [{ kind: "button" as const, label: `Pay with ${m.name}`, href: m.pay_link }] : []),
  ]);
}

export function invoiceModel(p: InvoiceDoc, client: Client, extra: { title: string; methods: PayMethod[]; notes: string; receiptNote: string; today: string }): DocModel {
  const paid = p.status === "paid";
  const issued = p.issued_on ?? p.created_at.slice(0, 10);
  const stamp: Stamp = paid
    ? { text: `Paid${p.paid_on ? ` on ${formatDay(p.paid_on)}` : ""}`, tone: "good" }
    : p.status === "cancelled"
      ? { text: "Cancelled: nothing to pay", tone: "void" }
      : p.status === "planned"
        ? { text: "Planned, not invoiced yet", tone: "due" }
        : invoiceLate(p, extra.today)
          ? { text: `Late: it was due ${formatDay(p.due_on!)}`, tone: "late" }
          : { text: p.due_on ? `Due ${formatDay(p.due_on)}` : "Due now", tone: "due" };
  const facts: [string, string][] = [[paid ? "Invoice date" : "Date", formatDay(issued)]];
  if (paid && p.paid_on) facts.push(["Paid on", formatDay(p.paid_on)]);
  else if (p.due_on && p.status !== "cancelled") facts.push(["Due", formatDay(p.due_on)]);

  const amount = usd(p.amount_usd);
  const sections: DocSection[] = [
    {
      type: "price",
      heading: paid ? "Payment received" : "Amount",
      label: paid ? "Amount paid" : p.status === "cancelled" ? "Amount, cancelled" : "Amount due",
      total: amount,
      detail: [paid ? (p.paid_on ? `Received ${formatDay(p.paid_on)}` : "Received") : p.status === "invoiced" && p.due_on ? `Due by ${formatDay(p.due_on)}` : "", "In US dollars"].filter(Boolean),
      lines: paid
        ? [
            [p.label, amount],
            ["Paid", amount],
            ["Left to pay", usd(0)],
          ]
        : [
            [p.label, amount],
            [p.status === "cancelled" ? "To pay" : "Total due", p.status === "cancelled" ? usd(0) : amount],
          ],
    },
  ];
  if (p.status === "invoiced" || p.status === "planned") {
    sections.push({ type: "text", heading: "How to pay", blocks: howToPay(extra.methods) });
    if (extra.notes.trim()) sections.push({ type: "text", blocks: toBlocks(extra.notes) });
  } else if (paid) {
    if (extra.receiptNote.trim()) sections.push({ type: "text", blocks: toBlocks(extra.receiptNote) });
  } else {
    sections.push({ type: "text", blocks: [{ kind: "p", runs: runs("This invoice was cancelled, so nothing is owed on it.") }] });
  }
  return {
    kind: paid ? "receipt" : "invoice",
    label: paid ? "Receipt" : "Invoice",
    title: extra.title || p.label,
    number: p.invoice_no ?? undefined,
    to: { heading: paid ? "Received from" : "Billed to", name: client.name, lines: [client.business, client.email].filter(Boolean) },
    facts,
    sections,
    stamp,
  };
}

/* ------------------------------------------------------ Payout receipts */

/** A payout to someone on your team, with their balance as it stood when you paid. */
export type PayoutDoc = {
  receipt_no: string | null;
  amount_cents: number;
  paid_on: string;
  method: string;
  /** Null on payouts recorded before receipts: those show the amount only. */
  owed_before_cents: number | null;
  owed_after_cents: number | null;
  ahead_cents: number | null;
  covers: Cover[];
};

/** The person you paid. `role` is how they work with you, like Partner. */
export type Payee = { name: string; email: string; role: string };

export function payoutModel(p: PayoutDoc, payee: Payee, extra: { note: string }): DocModel {
  const amount = money(p.amount_cents);
  const lines: [string, string][] = p.covers.map((c) => [c.label, money(c.cents)]);
  if (p.ahead_cents) lines.push(["Paid ahead of what's owed", money(p.ahead_cents)]);
  if (!lines.length) lines.push(["Paid", amount]);
  const facts: [string, string][] = [["Paid on", formatDay(p.paid_on)]];
  if (p.method) facts.push(["Paid through", p.method]);
  const sections: DocSection[] = [
    {
      type: "price",
      heading: "Payment",
      label: "Amount paid",
      total: amount,
      detail: [`Sent ${formatDay(p.paid_on)}`, p.method ? `Through ${p.method}` : "", "In US dollars"].filter(Boolean),
      lines,
    },
  ];
  if (p.owed_before_cents != null && p.owed_after_cents != null)
    sections.push({
      type: "facts",
      heading: "Your balance",
      rows: [
        ["Owed to you before this", money(p.owed_before_cents)],
        ["Paid now", amount],
        ["Still owed to you", money(p.owed_after_cents)],
      ],
    });
  if (extra.note.trim()) sections.push({ type: "text", blocks: toBlocks(extra.note) });
  return {
    kind: "receipt",
    label: "Payout receipt",
    title: `Payment to ${payee.name}`,
    number: p.receipt_no ?? undefined,
    to: { heading: "Paid to", name: payee.name, lines: [payee.role, payee.email].filter(Boolean) },
    facts,
    sections,
    stamp: { text: `Paid on ${formatDay(p.paid_on)}`, tone: "good" },
  };
}

/** Where an invoice stands, for your lists. */
export type InvoiceState = "planned" | "unsent" | "sent" | "opened" | "says_paid" | "late" | "paid" | "cancelled";
export const INVOICE_STATES: [InvoiceState, string][] = [
  ["unsent", "Not sent yet"],
  ["sent", "Sent, not opened"],
  ["opened", "Opened"],
  ["says_paid", "Client says paid"],
  ["late", "Late"],
  ["paid", "Paid"],
  ["planned", "Planned"],
  ["cancelled", "Cancelled"],
];

export function invoiceState(p: Pick<InvoiceDoc, "status" | "due_on"> & { sent_at: string | null; viewed_at: string | null; client_says_paid_at: string | null }, today: string): InvoiceState {
  if (p.status === "planned" || p.status === "paid" || p.status === "cancelled") return p.status;
  if (p.client_says_paid_at) return "says_paid";
  if (invoiceLate(p, today)) return "late";
  if (!p.sent_at) return "unsent";
  return p.viewed_at ? "opened" : "sent";
}
