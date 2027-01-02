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
  | { type: "facts"; heading?: string; rows: [string, string][] };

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
