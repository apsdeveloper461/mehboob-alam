import { formatDay, usd } from "@/lib/crm/schema";

/**
 * A client's journey, from the first lead to the end:
 * Lead → Proposal → Contract signed → Deposit paid → In progress → Delivered → Paid in full → Closed.
 *
 * Worked out from what the CRM already holds (proposals, contracts, payments, the team's jobs and
 * the delivery day), so it's never out of step. Each step is done, skipped (a Fiverr or Upwork
 * order needs no contract), the current one, or still to come. The current step is the first one
 * not done, and it says what's next: for you, with the button to do it, and for the client, in
 * their portal. Pure, so `npm run test:journey` can check it.
 */

export type JourneyStepKey = "lead" | "proposal" | "contract" | "deposit" | "progress" | "delivered" | "paid" | "closed";

export const JOURNEY_STEPS: [JourneyStepKey, string][] = [
  ["lead", "Lead"],
  ["proposal", "Proposal"],
  ["contract", "Contract signed"],
  ["deposit", "Deposit paid"],
  ["progress", "In progress"],
  ["delivered", "Delivered"],
  ["paid", "Paid in full"],
  ["closed", "Closed"],
];

export const journeyLabel = (key: JourneyStepKey) => JOURNEY_STEPS.find(([k]) => k === key)?.[1] ?? key;

/** Orders from these platforms are covered by the platform's own terms, so they need no contract. */
export const PLATFORM_SOURCES = ["fiverr", "upwork"];

export type JourneyPayment = {
  id: number;
  status: "planned" | "invoiced" | "paid" | "cancelled";
  label: string;
  amount_usd: number;
  due_on: string | null;
  sent_at: string | null;
  client_says_paid_at: string | null;
  invoice_no: string | null;
  token: string;
};

export type JourneyInput = {
  leadId: number;
  source: string;
  deliveredOn: string | null;
  /** A sale was recorded (from an order, say) even without an accepted proposal. */
  hasSale: boolean;
  proposals: { id: number; status: string; valid_until: string | null; token: string }[];
  contracts: { id: number; status: string; sent_at: string | null; token: string }[];
  payments: JourneyPayment[];
  /** The team's jobs on this client's sales. */
  work: { status: string }[];
};

export type StepState = "done" | "current" | "todo" | "skipped";
export type JourneyLink = { label: string; href: string };
export type JourneyNext = { text: string; action: JourneyLink | null; waiting: boolean };

export type Journey = {
  steps: { key: JourneyStepKey; label: string; state: StepState }[];
  current: JourneyStepKey;
  /** For you: what's next, and the button to do it. `waiting` means the next move is theirs. */
  next: JourneyNext;
  /** For the client, in their portal. */
  client: { text: string; action: JourneyLink | null };
  /** What the client still has to pay, in dollars. */
  due: number;
  contract: "signed" | "sent" | "draft" | "none" | "not needed";
};

const next = (text: string, action: JourneyLink | null = null, waiting = false): JourneyNext => ({ text, action, waiting });

/** The journey as it stands today (yyyy-mm-dd, your time zone). */
export function journeyFor(input: JourneyInput, today: string): Journey {
  const lead = (section: string) => `/admin/crm/leads/${input.leadId}#${section}`;
  const live = input.payments.filter((p) => p.status !== "cancelled");
  const paidAny = live.some((p) => p.status === "paid");
  const paidAll = live.length > 0 && live.every((p) => p.status === "paid");
  const openContracts = input.contracts.filter((c) => c.status !== "void");
  const signed = input.contracts.some((c) => c.status === "signed");
  const platform = PLATFORM_SOURCES.includes(input.source);
  const contractSkipped = !signed && platform && openContracts.length === 0;
  const workDone = input.work.length > 0 && input.work.every((w) => w.status === "delivered");

  const done: Record<JourneyStepKey, boolean> = {
    lead: true,
    proposal: input.proposals.some((p) => p.status === "accepted") || input.hasSale,
    contract: signed,
    deposit: paidAny,
    progress: Boolean(input.deliveredOn) || workDone,
    delivered: Boolean(input.deliveredOn),
    paid: paidAll,
    closed: false,
  };
  const skipped = (key: JourneyStepKey) => key === "contract" && contractSkipped;
  const open = JOURNEY_STEPS.find(([key]) => key !== "closed" && !done[key] && !skipped(key));
  const current: JourneyStepKey = open ? open[0] : "closed";
  done.closed = !open;

  const steps = JOURNEY_STEPS.map(([key, label]) => ({
    key,
    label,
    state: (done[key] ? "done" : skipped(key) ? "skipped" : key === current ? "current" : "todo") as StepState,
  }));

  /* What's next with the money: the first invoice for the deposit, what's left for "paid in full". */
  const invoice = (p: JourneyPayment) => ({ label: "Open the invoice", href: `/admin/crm/invoices/${p.id}` });
  const name = (p: JourneyPayment) => p.invoice_no ?? p.label;
  /* A client who says they've paid comes first, whatever step the project is at (often the
     final invoice, paid while the work is still under way). */
  const says = live.find((p) => p.status === "invoiced" && p.client_says_paid_at);
  const saysNext = (p: JourneyPayment) => next(`They say they've paid ${name(p)}. Check the money arrived, then mark it paid.`, { label: "Check the payment", href: `/admin/crm/invoices/${p.id}` });
  const moneyNext = (): JourneyNext => {
    if (says) return saysNext(says);
    const late = live.find((p) => p.status === "invoiced" && p.due_on && p.due_on < today);
    if (late) return next(`${name(late)} is late: it was due ${formatDay(late.due_on!)}.`, invoice(late));
    const unsent = live.find((p) => p.status === "invoiced" && !p.sent_at);
    if (unsent) return next(`Send ${name(unsent)} for ${usd(unsent.amount_usd)} (${unsent.label.toLowerCase()}).`, invoice(unsent));
    const waiting = live.find((p) => p.status === "invoiced");
    if (waiting) return next(`Waiting for ${usd(waiting.amount_usd)} on ${name(waiting)}${waiting.due_on ? `, due ${formatDay(waiting.due_on)}` : ""}.`, invoice(waiting), true);
    // "Paid in full" comes after delivery, so a payment still planned here needs invoicing by hand.
    const planned = live.find((p) => p.status === "planned");
    if (planned) return next(`Invoice ${planned.label.toLowerCase()} (${usd(planned.amount_usd)}).`, invoice(planned));
    return next("Add the payments for this project.", { label: "Add a payment", href: lead("payments") });
  };

  const proposalNext = (): JourneyNext => {
    const sent = input.proposals.find((p) => p.status === "sent");
    if (sent && sent.valid_until && sent.valid_until < today)
      return next(`The proposal ran out on ${formatDay(sent.valid_until)}. Send a new one.`, { label: "Open the proposal", href: `/admin/crm/proposals/${sent.id}` });
    if (sent)
      return next(
        `Waiting for them to accept the proposal${sent.valid_until ? `. It's open until ${formatDay(sent.valid_until)}` : ""}.`,
        { label: "Open the proposal", href: `/admin/crm/proposals/${sent.id}` },
        true,
      );
    const draft = input.proposals.find((p) => p.status === "draft");
    if (draft) return next("Check the proposal and send it.", { label: "Open the draft", href: `/admin/crm/proposals/${draft.id}` });
    if (input.proposals.some((p) => p.status === "declined"))
      return next("They declined the proposal. Ask what didn't fit, then send a new one.", { label: "Write a proposal", href: lead("proposal") });
    return next("Write a proposal.", { label: "Write a proposal", href: lead("proposal") });
  };

  const contractNext = (): JourneyNext => {
    const sent = openContracts.find((c) => c.status === "sent");
    if (sent)
      return next(
        `Waiting for their signature. Sent ${sent.sent_at ? formatDay(sent.sent_at.slice(0, 10)) : "already"}.`,
        { label: "Open the contract", href: `/admin/crm/contracts/${sent.id}` },
        true,
      );
    const draft = openContracts.find((c) => c.status === "draft");
    if (draft) return next("Check the contract and send it to sign.", { label: "Open the draft", href: `/admin/crm/contracts/${draft.id}` });
    return next("Make the contract.", { label: "Make the contract", href: lead("contracts") });
  };

  const jobs = `${input.work.filter((w) => w.status === "delivered").length} of ${input.work.length} job${input.work.length === 1 ? "" : "s"} delivered`;
  const nextFor: Record<JourneyStepKey, () => JourneyNext> = {
    lead: proposalNext,
    proposal: proposalNext,
    contract: contractNext,
    deposit: moneyNext,
    progress: () =>
      input.work.length
        ? next(`The work is under way: ${jobs}.`, { label: "See the work", href: "/admin/crm/work" }, true)
        : next("Do the work, then mark the project delivered when it's live.", { label: "Mark it delivered", href: lead("delivered") }),
    delivered: () => next("The work is done. Mark the project delivered when it's live.", { label: "Mark it delivered", href: lead("delivered") }),
    paid: moneyNext,
    closed: () => next("All done: delivered and paid in full."),
  };

  return {
    steps,
    current,
    next: says ? saysNext(says) : nextFor[current](),
    client: clientView(current, input, live, today),
    due: live.filter((p) => p.status !== "paid").reduce((sum, p) => sum + p.amount_usd, 0),
    contract: signed ? "signed" : openContracts.some((c) => c.status === "sent") ? "sent" : openContracts.length ? "draft" : platform ? "not needed" : "none",
  };
}

/** How the current step reads to the client, with the link to act on it when the move is theirs. */
function clientView(current: JourneyStepKey, input: JourneyInput, live: JourneyPayment[], today: string): Journey["client"] {
  const payment = (final: boolean) => {
    if (live.some((p) => p.status === "invoiced" && p.client_says_paid_at)) return { text: "Thank you. I'm checking your payment, and you'll get a receipt.", action: null };
    const open = live.find((p) => p.status === "invoiced" && p.invoice_no);
    if (open) {
      const when = open.due_on ? (open.due_on < today ? `, which was due ${formatDay(open.due_on)}` : `, due ${formatDay(open.due_on)}`) : "";
      return { text: `Your invoice ${open.invoice_no} for ${usd(open.amount_usd)} is ready${when}.`, action: { label: "See how to pay", href: `/invoice/${open.token}` } };
    }
    return { text: final ? "The rest is due once the work is delivered. I'll send the invoice then." : "Your first invoice is on its way.", action: null };
  };
  switch (current) {
    case "lead":
    case "proposal": {
      const sent = input.proposals.find((p) => p.status === "sent" && (!p.valid_until || p.valid_until >= today));
      return sent
        ? { text: "Your proposal is ready to read and accept.", action: { label: "Open the proposal", href: `/proposal/${sent.token}` } }
        : { text: "I'm preparing your proposal.", action: null };
    }
    case "contract": {
      const sent = input.contracts.find((c) => c.status === "sent");
      return sent
        ? { text: "The agreement is ready to read and sign.", action: { label: "Read and sign", href: `/contract/${sent.token}` } }
        : { text: "I'm preparing the agreement for you to sign.", action: null };
    }
    case "deposit":
      return payment(false);
    case "progress":
      if (live.some((p) => p.status === "invoiced" && p.client_says_paid_at)) return payment(true);
      return { text: "I'm building it. I'll email you at each step.", action: null };
    case "delivered":
      return { text: "The work is done. I'm checking everything before it goes live.", action: null };
    case "paid":
      return payment(true);
    case "closed":
      return { text: "All done. Thank you for working with me.", action: null };
  }
}

/* ------------------------------------------------------------ Needs attention */

export type AttentionKind = "says_paid" | "late_invoice" | "unsigned" | "proposal_ending" | "late_job" | "partner_lead" | "email_failed";

/** Each kind, in the order they're shown, with its heading. */
export const ATTENTION_KINDS: [AttentionKind, string][] = [
  ["says_paid", "Clients who say they've paid"],
  ["late_invoice", "Late invoices"],
  ["unsigned", "Contracts not signed"],
  ["proposal_ending", "Proposals running out"],
  ["late_job", "Late jobs"],
  ["partner_lead", "Partner leads not contacted"],
  ["email_failed", "Emails that didn't arrive"],
];

export type AttentionItem = { kind: AttentionKind; title: string; detail: string; href: string; since: string };

export type AttentionRows = {
  payments: { id: number; lead_name: string; label: string; invoice_no: string | null; amount_usd: number; due_on: string | null; status: string; client_says_paid_at: string | null }[];
  contracts: { id: number; lead_name: string; title: string; status: string; sent_at: string | null }[];
  proposals: { id: number; lead_name: string; title: string; status: string; valid_until: string | null }[];
  jobs: { id: number; lead_name: string; person_name: string; work: string; due_on: string | null; status: string }[];
  partnerLeads: { id: number; name: string; business: string; partner_name: string; stage: string; created_at: string }[];
  emails: { id: number; lead_id: number | null; lead_name: string; subject: string; status: string; direction: string; created_at: string }[];
};

/** How long each thing may wait before it shows. */
export const ATTENTION_DAYS = { unsigned: 3, proposalEnding: 2, proposalGone: 7, partnerLead: 2, failedEmails: 7 };

const DAY = 86_400_000;
const plusDays = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
const daysSince = (iso: string, now: Date) => Math.floor((now.getTime() - Date.parse(iso)) / DAY);
const daysLate = (day: string, today: string) => Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${day}T00:00:00Z`)) / DAY);
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** What's going wrong, from candidate rows: each rule decides for itself, so the rows may hold more. */
export function attentionItems(rows: AttentionRows, today: string, now: Date): AttentionItem[] {
  const items: AttentionItem[] = [];
  for (const p of rows.payments) {
    if (p.status !== "invoiced") continue;
    const what = p.invoice_no ?? p.label;
    if (p.client_says_paid_at)
      items.push({
        kind: "says_paid",
        title: `${p.lead_name}: says they paid ${what}`,
        detail: `${usd(p.amount_usd)}. Check the money arrived, then mark it paid.`,
        href: `/admin/crm/invoices/${p.id}`,
        since: p.client_says_paid_at,
      });
    else if (p.due_on && p.due_on < today)
      items.push({
        kind: "late_invoice",
        title: `${p.lead_name}: ${what} is ${plural(daysLate(p.due_on, today), "day")} late`,
        detail: `${p.label}, ${usd(p.amount_usd)}, due ${formatDay(p.due_on)}.`,
        href: `/admin/crm/invoices/${p.id}`,
        since: p.due_on,
      });
  }
  for (const c of rows.contracts) {
    if (c.status !== "sent" || !c.sent_at) continue;
    const waited = daysSince(c.sent_at, now);
    if (waited >= ATTENTION_DAYS.unsigned)
      items.push({ kind: "unsigned", title: `${c.lead_name}: not signed after ${plural(waited, "day")}`, detail: c.title, href: `/admin/crm/contracts/${c.id}`, since: c.sent_at });
  }
  for (const p of rows.proposals) {
    // Running out within two days, or ran out in the last week and still not answered.
    if (p.status !== "sent" || !p.valid_until || p.valid_until > plusDays(today, ATTENTION_DAYS.proposalEnding) || p.valid_until < plusDays(today, -ATTENTION_DAYS.proposalGone)) continue;
    const left = daysLate(today, p.valid_until);
    const when = left < 0 ? `ran out on ${formatDay(p.valid_until)}` : left === 0 ? "runs out today" : left === 1 ? "runs out tomorrow" : `runs out in ${left} days`;
    items.push({
      kind: "proposal_ending",
      title: `${p.lead_name}: the proposal ${when}`,
      detail: `${p.title}. ${left < 0 ? "They can't accept it any more: send a new one." : "Nudge them, or give them more time."}`,
      href: `/admin/crm/proposals/${p.id}`,
      since: p.valid_until,
    });
  }
  for (const j of rows.jobs) {
    if (j.status === "delivered" || !j.due_on || j.due_on >= today) continue;
    items.push({
      kind: "late_job",
      title: `${j.person_name || "Someone"}: ${plural(daysLate(j.due_on, today), "day")} late for ${j.lead_name}`,
      detail: `${j.work || "Their job"}, due ${formatDay(j.due_on)}.`,
      href: "/admin/crm/work?show=late",
      since: j.due_on,
    });
  }
  for (const l of rows.partnerLeads) {
    const waited = daysSince(l.created_at, now);
    if (l.stage !== "new" || waited < ATTENTION_DAYS.partnerLead) continue;
    items.push({
      kind: "partner_lead",
      title: `${l.name}${l.business ? `, ${l.business}` : ""}: not contacted after ${plural(waited, "day")}`,
      detail: `Brought by ${l.partner_name || "a partner"}.`,
      href: `/admin/crm/leads/${l.id}`,
      since: l.created_at,
    });
  }
  for (const e of rows.emails) {
    if (e.direction !== "out" || !["failed", "bounced"].includes(e.status) || daysSince(e.created_at, now) > ATTENTION_DAYS.failedEmails) continue;
    items.push({
      kind: "email_failed",
      title: `${e.lead_name || "A lead"}: ${e.status === "bounced" ? "the email bounced" : "the email didn't send"}`,
      detail: e.subject || "(no subject)",
      href: e.lead_id ? `/admin/crm/leads/${e.lead_id}` : "/admin/crm/email",
      since: e.created_at,
    });
  }
  const order = new Map(ATTENTION_KINDS.map(([k], i) => [k, i]));
  return items.sort((a, b) => order.get(a.kind)! - order.get(b.kind)! || a.since.localeCompare(b.since));
}

/** The list as email text: a short heading for each kind, then its items. */
export function attentionText(items: AttentionItem[]): string {
  const blocks: string[] = [];
  for (const [kind, heading] of ATTENTION_KINDS) {
    const here = items.filter((i) => i.kind === kind);
    if (!here.length) continue;
    const list = here.slice(0, 15).map((i) => `- ${i.title}. ${i.detail}`);
    if (here.length > 15) list.push(`- And ${here.length - 15} more.`);
    blocks.push(`${heading} (${here.length})`, list.join("\n"));
  }
  return blocks.join("\n\n");
}
