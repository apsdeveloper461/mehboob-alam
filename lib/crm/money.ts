/**
 * All the money maths in one place: admin pages, portals and reports use only this,
 * so a sale's numbers are the same everywhere.
 *
 * Pure on purpose (no database, no imports), so `npm run test:money` can check it.
 * Money is in cents and percentages in basis points: 1% = 100 bp.
 */

export type LineKind = "platform_fee" | "transaction_fee" | "withdrawal_fee" | "government_tax" | "project_cost" | "other";

/** A fee, tax or cost on a sale: a percentage of the sale price, or a fixed amount. */
export type MoneyLine = { id?: number; kind: LineKind; label: string; percent_bp: number | null; amount_cents: number | null };

/** The order lines are shown in, and what each kind is called. */
export const LINE_KINDS: [LineKind, string][] = [
  ["platform_fee", "Platform fee"],
  ["transaction_fee", "Transaction fee"],
  ["withdrawal_fee", "Withdrawal fee"],
  ["government_tax", "Government tax"],
  ["project_cost", "Project cost"],
  ["other", "Other"],
];
export const lineKindLabel = (kind: string) => LINE_KINDS.find(([k]) => k === kind)?.[1] ?? kind;

/** Fees and taxes take money on its way to you; costs are what the work itself needed. */
export const FEE_KINDS: LineKind[] = ["platform_fee", "transaction_fee", "withdrawal_fee"];
export const TAX_KINDS: LineKind[] = ["government_tax"];

/** What a line takes from a sale of this price. Percentages round to the nearest cent. */
export const lineAmount = (line: Pick<MoneyLine, "percent_bp" | "amount_cents">, priceCents: number) =>
  line.amount_cents != null ? line.amount_cents : Math.round((priceCents * (line.percent_bp ?? 0)) / 10_000);

/* ----------------------------------------------------------- Pay rules */

/** One step of a percentage rule. `min` counts in, `max` doesn't: 0 to 100000 is "under $1,000". */
export type Step = { min_cents: number; max_cents: number | null; percent_bp: number };

export type Rule =
  | { type: "fixed"; amount_cents: number }
  | {
      type: "percent";
      steps: Step[];
      /** Which amount picks the step. */
      condition_on: "price" | "net";
      /** Which amount the step's percentage is taken from. */
      paid_on: "price" | "net";
    };

/** The step an amount falls in, or null when no step covers it. */
export function pickStep(steps: Step[], amountCents: number): Step | null {
  return steps.find((s) => amountCents >= s.min_cents && (s.max_cents == null || amountCents < s.max_cents)) ?? null;
}

/**
 * What one person earns from a sale by their rule. One step applies to the whole
 * amount (it is not split into parts), and nobody earns less than nothing.
 */
export function shareAmount(rule: Rule, priceCents: number, netCents: number): number {
  if (rule.type === "fixed") return Math.max(0, rule.amount_cents);
  const step = pickStep(rule.steps, rule.condition_on === "price" ? priceCents : netCents);
  if (!step) return 0;
  const base = rule.paid_on === "price" ? priceCents : netCents;
  return Math.max(0, Math.round((base * step.percent_bp) / 10_000));
}

/** A share on a sale. Work shares (developers, helpers) are costs and come off before net profit. */
export type Share = { id?: number; label: string; detail?: string; rule: Rule; is_cost: boolean; amount_cents?: number | null };

/** What someone gets when no pay rule was set for them: nothing, until you set one or type an amount. */
export const ZERO_RULE: Rule = { type: "fixed", amount_cents: 0 };

/* ------------------------------------------------------ People and parts */

export type Role = "partner" | "salesperson" | "developer" | "platform";
/** The roles that are paid by a rule. Platforms take a fee instead. */
export type PaidRole = Exclude<Role, "platform">;

export const ROLES: [Role, string, string][] = [
  ["partner", "Partner", "Brings clients from their own contacts"],
  ["salesperson", "Salesperson", "Works leads and closes sales"],
  ["developer", "Developer or helper", "Does the client work: developer, designer, assistant"],
  ["platform", "Platform", "Fiverr, Upwork and the like: takes a fee from each sale"],
];
export const PAID_ROLES: PaidRole[] = ["partner", "salesperson", "developer"];
export const roleLabel = (role: string) => ROLES.find(([r]) => r === role)?.[1] ?? role;

/** What someone did on a sale. Work is a cost; bringing and closing are commissions. */
export type Part = "brought" | "closed" | "work";
export const PARTS: [Part, string][] = [
  ["brought", "Brought the client"],
  ["closed", "Closed the sale"],
  ["work", "Did the work"],
];
export const partLabel = (part: string) => PARTS.find(([p]) => p === part)?.[1] ?? part;
/** The part a role usually plays on a sale. */
export const partForRole = (role: PaidRole): Part => (role === "partner" ? "brought" : role === "salesperson" ? "closed" : "work");

/** When a share becomes owed: as the client pays, or once the work is delivered. */
export type OwedWhen = "as_client_pays" | "on_delivery";
export const OWED_WHEN: [OwedWhen, string][] = [
  ["as_client_pays", "As the client pays"],
  ["on_delivery", "When their work is delivered"],
];

export type WorkStatus = "todo" | "in_progress" | "delivered";
export const WORK_STATUSES: [WorkStatus, string][] = [
  ["todo", "Not started"],
  ["in_progress", "In progress"],
  ["delivered", "Delivered"],
];
export const workStatusLabel = (status: string) => WORK_STATUSES.find(([s]) => s === status)?.[1] ?? status;

/** A platform's fee in words. */
export const platformFee = (feeBp: number | null) => (feeBp != null ? `Takes ${percent(feeBp)} of each sale` : "No fee set");

/** A rule in plain words: "10% of net profit when the sale price is under $1,000, then 5%". */
export function describeRule(rule: Rule | null): string {
  if (!rule) return "No rule set";
  if (rule.type === "fixed") return rule.amount_cents > 0 ? `${money(rule.amount_cents)} per sale` : "Nothing yet, no pay rule was set";
  const paid = rule.paid_on === "price" ? "the sale price" : "net profit";
  const by = rule.condition_on === "price" ? "the sale price" : "net profit";
  const steps = [...rule.steps].sort((a, b) => a.min_cents - b.min_cents);
  if (steps.length === 0) return "No percentage set";
  if (steps.length === 1) return `${percent(steps[0].percent_bp)} of ${paid}`;
  const parts = steps.map((s, i) => (i === 0 ? `${percent(s.percent_bp)} of ${paid} when ${by} is under ${money(s.max_cents ?? 0)}` : s.max_cents == null ? `${percent(s.percent_bp)} from ${money(s.min_cents)}` : `${percent(s.percent_bp)} from ${money(s.min_cents)} to under ${money(s.max_cents)}`));
  return parts.join(", then ");
}

/**
 * How much of a share is owed now. Shares paid as the client pays follow the money
 * that came in; work paid on delivery is owed in full once delivered, and not before.
 */
export function shareOwed(amountCents: number, when: OwedWhen, status: WorkStatus, paidCents: number, priceCents: number): number {
  if (when === "on_delivery") return status === "delivered" ? amountCents : 0;
  return owedSoFar(amountCents, paidCents, priceCents);
}

export type Balance = {
  /** Everything their sales will pay them once the clients have paid in full. */
  earned: number;
  /** What is owed to them so far. */
  owed: number;
  /** What you already paid them. */
  paid: number;
  /** What to pay them now. */
  toPay: number;
  /** Paid ahead of what's owed. */
  ahead: number;
  /** Not owed yet: waiting for client payments or for the work to be delivered. */
  toCome: number;
};

/** A person's money from their shares and the payouts you made them. */
export function balance(shares: { amount: number; owed: number }[], payouts: number[]): Balance {
  const earned = shares.reduce((sum, s) => sum + s.amount, 0);
  const owed = shares.reduce((sum, s) => sum + s.owed, 0);
  const paid = payouts.reduce((sum, p) => sum + p, 0);
  return { earned, owed, paid, toPay: Math.max(0, owed - paid), ahead: Math.max(0, paid - owed), toCome: Math.max(0, earned - owed) };
}

/** One thing a payout pays for, on its receipt. */
export type Cover = { label: string; cents: number };

/**
 * What a payout pays for. Payouts aren't tied to one sale, so money owed is paid oldest first:
 * earlier payouts (`paidBefore`) use up the oldest owed amounts, and this one covers what comes
 * next. Anything beyond what's owed is paid ahead.
 */
export function payoutCovers(owed: { label: string; owed: number }[], paidBefore: number, amount: number): { covers: Cover[]; ahead: number } {
  let skip = Math.max(0, paidBefore);
  let left = Math.max(0, amount);
  const covers: Cover[] = [];
  for (const item of owed) {
    if (left <= 0) break;
    let open = Math.max(0, item.owed);
    const used = Math.min(skip, open);
    skip -= used;
    open -= used;
    if (open <= 0) continue;
    const take = Math.min(open, left);
    const same = covers.find((c) => c.label === item.label);
    if (same) same.cents += take;
    else covers.push({ label: item.label, cents: take });
    left -= take;
  }
  return { covers, ahead: left };
}

/* ----------------------------------------------------------- Breakdown */

export type Breakdown = {
  price: number;
  lines: (MoneyLine & { amount: number })[];
  fees: number;
  taxes: number;
  costs: number;
  /** Developers and helpers paid for the work. */
  work: (Share & { amount: number })[];
  workTotal: number;
  net: number;
  /** Partners and salespeople, paid after net profit. */
  commissions: (Share & { amount: number })[];
  commissionTotal: number;
  /** What is left for you. Can be below zero when a sale loses money. */
  yours: number;
  /** Your share as a part of the sale price, 0 to 1 (0 for a free sale). */
  margin: number;
};

/**
 * Sale price, then fees, taxes, project costs and work, gives net profit; then
 * commissions, gives your share. A share with a set `amount_cents` uses that amount
 * (changed by hand on the sale); otherwise its rule works it out.
 */
export function breakdown(priceCents: number, lines: MoneyLine[], shares: Share[] = []): Breakdown {
  const priced = lines.map((line) => ({ ...line, amount: lineAmount(line, priceCents) }));
  const sum = (kinds: LineKind[] | null) => priced.filter((l) => (kinds ? kinds.includes(l.kind) : !FEE_KINDS.includes(l.kind) && !TAX_KINDS.includes(l.kind))).reduce((total, l) => total + l.amount, 0);
  const fees = sum(FEE_KINDS);
  const taxes = sum(TAX_KINDS);
  const costs = sum(null);

  // Work is paid before net profit, so its rule can only use the sale price.
  const work = shares.filter((s) => s.is_cost).map((s) => ({ ...s, amount: s.amount_cents ?? shareAmount(s.rule, priceCents, priceCents) }));
  const workTotal = work.reduce((total, s) => total + s.amount, 0);
  const net = priceCents - fees - taxes - costs - workTotal;

  const commissions = shares.filter((s) => !s.is_cost).map((s) => ({ ...s, amount: s.amount_cents ?? shareAmount(s.rule, priceCents, Math.max(0, net)) }));
  const commissionTotal = commissions.reduce((total, s) => total + s.amount, 0);
  const yours = net - commissionTotal;
  return { price: priceCents, lines: priced, fees, taxes, costs, work, workTotal, net, commissions, commissionTotal, yours, margin: priceCents > 0 ? yours / priceCents : 0 };
}

/**
 * How much of a share is owed so far. Paid in step with the client: when half the
 * sale price has come in, half the share is owed. Never more than the share.
 */
export function owedSoFar(shareCents: number, paidCents: number, priceCents: number): number {
  if (priceCents <= 0) return paidCents > 0 ? shareCents : 0;
  return Math.min(shareCents, Math.round((shareCents * Math.max(0, paidCents)) / priceCents));
}

/* ------------------------------------------------------------- Display */

/** $1,234.50, or $1,234 when there are no cents. Negative amounts get a minus sign. */
export function money(cents: number) {
  const sign = cents < 0 ? "−" : "";
  const abs = Math.abs(cents);
  const whole = abs % 100 === 0;
  return `${sign}$${(abs / 100).toLocaleString("en-US", { minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: 2 })}`;
}

/** 2.5% from 250 bp. */
export const percent = (bp: number) => `${(bp / 100).toLocaleString("en-US", { maximumFractionDigits: 2 })}%`;
