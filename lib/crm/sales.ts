import "server-only";
import { supabase } from "@/lib/supabase";
import type { LineInput, MethodInput, MoneySettings, SaleInput } from "@/lib/schemas/money";
import type { Payment } from "./after-sale";
import { addActivities } from "./db";
import { getFlag, setFlag } from "./email";
import { balance, breakdown, money, partLabel, shareOwed, type Balance, type Breakdown, type MoneyLine } from "./money";
import { addShare, listPayouts, SHARE_COLUMNS, shareFromRow, startingPeople, type Payout, type SaleShare } from "./people";

/**
 * Sales and their money (plan phase 1). A won deal becomes a sale with its own
 * fee, tax and cost lines; `breakdown` in ./money turns them into net profit and
 * your share. Payments are linked to the sale they pay for.
 */

const db = supabase;

function must<T>(result: { data: T | null; error: { message: string } | null }): T {
  if (result.error) throw new Error(result.error.message);
  return result.data as T;
}

/* ------------------------------------------------------ Payment methods */

export type PaymentMethod = { id: number; name: string; transaction_bp: number; withdrawal_bp: number; active: boolean };
const METHOD_COLUMNS = "id,name,transaction_bp,withdrawal_bp,active";

export const listMethods = async () => must(await db().from("crm_payment_methods").select(METHOD_COLUMNS).order("active", { ascending: false }).order("name")) as PaymentMethod[];

async function getMethod(id: number | null) {
  if (!id) return null;
  return must(await db().from("crm_payment_methods").select(METHOD_COLUMNS).eq("id", id).maybeSingle()) as PaymentMethod | null;
}

const duplicateName = (message: string) => (/duplicate key/i.test(message) ? "You already have a payment method with that name." : message);

export async function saveMethod(id: number | null, input: MethodInput) {
  const result = id ? await db().from("crm_payment_methods").update(input).eq("id", id).select("id") : await db().from("crm_payment_methods").insert(input).select("id");
  if (result.error) throw new Error(duplicateName(result.error.message));
}

export async function deleteMethod(id: number) {
  must(await db().from("crm_payment_methods").delete().eq("id", id).select("id"));
}

/* --------------------------------------------------------- Money settings */

const SETTINGS_KEY = "money";
const DEFAULT_SETTINGS: MoneySettings = { tax_bp: 0 };

export async function getMoneySettings(): Promise<MoneySettings> {
  const value = (await getFlag(SETTINGS_KEY)) as Partial<MoneySettings> | null;
  return { ...DEFAULT_SETTINGS, ...(value ?? {}) };
}

export const saveMoneySettings = (settings: MoneySettings) => setFlag(SETTINGS_KEY, settings);

/* ------------------------------------------------------------------ Sales */

export type Sale = {
  id: number;
  lead_id: number;
  proposal_id: number | null;
  title: string;
  package: string;
  price_cents: number;
  closed_on: string;
  payment_method_id: number | null;
  note: string;
  created_at: string;
};
export type SaleLine = MoneyLine & { id: number; auto: boolean };

/** Someone on a sale, with what the sale pays them and how much of it is owed so far. */
export type ShareMoney = SaleShare & { amount: number; owed: number };

/** A sale with what has been paid, the people on it and its money worked out. */
export type SaleSummary = Sale & { lead_name: string; lead_business: string; paid_cents: number; owed_cents: number; shares: ShareMoney[]; money: Breakdown };

const SALE_COLUMNS = "id,lead_id,proposal_id,title,package,price_cents,closed_on,payment_method_id,note,created_at";
const LINE_COLUMNS = "id,kind,label,percent_bp,amount_cents,auto";

type Joined = Sale & {
  crm_leads: { name: string; business: string } | null;
  crm_sale_lines: SaleLine[];
  crm_payments: { amount_usd: number; status: Payment["status"] }[];
  crm_sale_shares: SaleShare[];
};

function summarise({ crm_leads, crm_sale_lines, crm_payments, crm_sale_shares, ...sale }: Joined): SaleSummary {
  const price = Number(sale.price_cents);
  const paid = crm_payments.filter((p) => p.status === "paid").reduce((sum, p) => sum + p.amount_usd * 100, 0);
  const shares = (crm_sale_shares ?? []).map(shareFromRow).sort((a, b) => a.id - b.id);
  const money = breakdown(
    price,
    crm_sale_lines.map(fromRow),
    shares.map((s) => ({ id: s.id, label: s.person?.name ?? "Someone", detail: partLabel(s.part), rule: s.rule, is_cost: s.part === "work", amount_cents: s.amount_cents })),
  );
  const amounts = new Map([...money.work, ...money.commissions].map((s) => [s.id, s.amount]));
  return {
    ...sale,
    price_cents: price,
    lead_name: crm_leads?.name ?? "",
    lead_business: crm_leads?.business ?? "",
    paid_cents: paid,
    owed_cents: Math.max(0, price - paid),
    shares: shares.map((s) => {
      const amount = amounts.get(s.id) ?? 0;
      return { ...s, amount, owed: shareOwed(amount, s.owed_when, s.status, paid, price) };
    }),
    money,
  };
}

const fromRow = (line: SaleLine): SaleLine => ({ ...line, amount_cents: line.amount_cents == null ? null : Number(line.amount_cents) });

const JOINED = `${SALE_COLUMNS},crm_leads(name,business),crm_sale_lines(${LINE_COLUMNS}),crm_payments(amount_usd,status),crm_sale_shares(${SHARE_COLUMNS})`;

/** Every sale, newest first, with its money worked out. */
export async function listSales(): Promise<SaleSummary[]> {
  const rows = must(await db().from("crm_sales").select(JOINED).order("closed_on", { ascending: false }).order("id", { ascending: false }).limit(1000)) as unknown as Joined[];
  return rows.map(summarise);
}

export async function leadSales(leadId: number): Promise<SaleSummary[]> {
  const rows = must(await db().from("crm_sales").select(JOINED).eq("lead_id", leadId).order("closed_on", { ascending: false })) as unknown as Joined[];
  return rows.map(summarise);
}

export type SaleDetail = SaleSummary & { lines: SaleLine[]; method: PaymentMethod | null };

export async function getSale(id: number): Promise<SaleDetail | null> {
  const row = must(await db().from("crm_sales").select(JOINED).eq("id", id).maybeSingle()) as unknown as Joined | null;
  if (!row) return null;
  const lines = [...row.crm_sale_lines].map(fromRow).sort((a, b) => a.id - b.id);
  return { ...summarise(row), lines, method: await getMethod(row.payment_method_id) };
}

const PAYMENT_COLUMNS = "id,lead_id,proposal_id,label,amount_usd,due_on,status,paid_on,reminded_at,note,created_at";
export const salePayments = async (saleId: number) => must(await db().from("crm_payments").select(PAYMENT_COLUMNS).eq("sale_id", saleId).order("created_at").order("id")) as Payment[];

/** The lines a new sale starts with: its payment method's fees and your default tax. */
async function autoLines(method: PaymentMethod | null, settings: MoneySettings) {
  const lines: Omit<SaleLine, "id">[] = [];
  if (method?.transaction_bp) lines.push({ kind: "transaction_fee", label: `${method.name} transaction fee`, percent_bp: method.transaction_bp, amount_cents: null, auto: true });
  if (method?.withdrawal_bp) lines.push({ kind: "withdrawal_fee", label: `${method.name} withdrawal fee`, percent_bp: method.withdrawal_bp, amount_cents: null, auto: true });
  if (settings.tax_bp) lines.push({ kind: "government_tax", label: "Government tax", percent_bp: settings.tax_bp, amount_cents: null, auto: true });
  return lines;
}

/**
 * Records a sale for a lead. It starts with the payment method's fees and your
 * default tax, and takes the lead's payments that don't belong to a sale yet.
 */
export async function createSale(leadId: number, input: SaleInput, proposalId: number | null = null): Promise<number> {
  const [method, settings] = await Promise.all([getMethod(input.payment_method_id), getMoneySettings()]);
  const sale = must(
    await db()
      .from("crm_sales")
      .insert({ lead_id: leadId, proposal_id: proposalId, ...input })
      .select("id")
      .single(),
  ) as { id: number };
  const lines = await autoLines(method, settings);
  const people = await startingPeople(leadId);
  if (people.platform?.fee_bp) lines.unshift({ kind: "platform_fee", label: `${people.platform.name} fee`, percent_bp: people.platform.fee_bp, amount_cents: null, auto: true });
  if (lines.length) must(await db().from("crm_sale_lines").insert(lines.map((l) => ({ ...l, sale_id: sale.id }))).select("id"));
  for (const share of people.shares) await addShare(sale.id, share);

  let unlinked = db().from("crm_payments").update({ sale_id: sale.id }).eq("lead_id", leadId).is("sale_id", null);
  if (proposalId) unlinked = unlinked.or(`proposal_id.eq.${proposalId},proposal_id.is.null`);
  must(await unlinked.select("id"));

  await addActivities([{ lead_id: leadId, kind: "payment", body: `Sale recorded: ${input.title}, ${money(input.price_cents)}.` }]);
  return sale.id;
}

/** Saves the sale's details. A new payment method swaps in its own fees for the ones it filled in. */
export async function updateSale(id: number, input: SaleInput) {
  const current = must(await db().from("crm_sales").select("payment_method_id").eq("id", id).maybeSingle()) as { payment_method_id: number | null } | null;
  if (!current) throw new Error("That sale no longer exists.");
  must(await db().from("crm_sales").update({ ...input, updated_at: new Date().toISOString() }).eq("id", id).select("id"));
  if (current.payment_method_id !== input.payment_method_id) {
    must(await db().from("crm_sale_lines").delete().eq("sale_id", id).eq("auto", true).in("kind", ["transaction_fee", "withdrawal_fee"]).select("id"));
    const method = await getMethod(input.payment_method_id);
    const lines = (await autoLines(method, { tax_bp: 0 })).map((l) => ({ ...l, sale_id: id }));
    if (lines.length) must(await db().from("crm_sale_lines").insert(lines).select("id"));
  }
}

/** Removes the sale and its lines. Its payments stay on the lead. */
export async function deleteSale(id: number) {
  must(await db().from("crm_sales").delete().eq("id", id).select("id"));
}

export async function addLine(saleId: number, input: LineInput) {
  must(await db().from("crm_sale_lines").insert({ sale_id: saleId, ...input, auto: false }).select("id"));
}

/** An edited line is yours now, so changing the payment method leaves it alone. */
export async function updateLine(id: number, input: LineInput) {
  must(await db().from("crm_sale_lines").update({ ...input, auto: false }).eq("id", id).select("id"));
}

export async function deleteLine(id: number) {
  must(await db().from("crm_sale_lines").delete().eq("id", id).select("id"));
}

/** Adds a payment straight to a sale, for its lead. */
export async function addSalePayment(saleId: number, input: { label: string; amount_usd: number; due_on: string; status: "planned" | "invoiced" }) {
  const sale = must(await db().from("crm_sales").select("lead_id").eq("id", saleId).maybeSingle()) as { lead_id: number } | null;
  if (!sale) throw new Error("That sale no longer exists.");
  must(await db().from("crm_payments").insert({ lead_id: sale.lead_id, sale_id: saleId, label: input.label, amount_usd: input.amount_usd, due_on: input.due_on || null, status: input.status }).select("id"));
  await addActivities([{ lead_id: sale.lead_id, kind: "payment", body: `${input.status === "invoiced" ? "Invoiced" : "Planned"}: ${input.label}, $${input.amount_usd.toLocaleString("en-US")}${input.due_on ? `, due ${input.due_on}` : ""}.` }]);
}

/** The newest sale of a lead, so a payment added on the lead page pays for it. */
export async function latestSaleId(leadId: number): Promise<number | null> {
  const row = must(await db().from("crm_sales").select("id").eq("lead_id", leadId).order("closed_on", { ascending: false }).order("id", { ascending: false }).limit(1).maybeSingle()) as { id: number } | null;
  return row?.id ?? null;
}

/* ------------------------------------------------------- People's money */

/** One of a person's shares, with the sale it's from. */
export type PersonShare = ShareMoney & { sale_title: string; closed_on: string; lead_id: number; lead_name: string; price_cents: number };
export type PersonMoney = { balance: Balance; shares: PersonShare[]; payouts: Payout[] };

const emptyMoney = (): PersonMoney => ({ balance: balance([], []), shares: [], payouts: [] });

/** Each person's shares across all sales, their payouts, and what you owe them. */
export async function peopleMoney(): Promise<Map<number, PersonMoney>> {
  const [sales, payouts] = await Promise.all([listSales(), listPayouts()]);
  const map = new Map<number, PersonMoney>();
  const entry = (id: number) => {
    let e = map.get(id);
    if (!e) map.set(id, (e = emptyMoney()));
    return e;
  };
  for (const sale of sales) for (const share of sale.shares) entry(share.person_id).shares.push({ ...share, sale_title: sale.title, closed_on: sale.closed_on, lead_id: sale.lead_id, lead_name: sale.lead_name, price_cents: sale.price_cents });
  for (const payout of payouts) entry(payout.person_id).payouts.push(payout);
  for (const e of map.values()) e.balance = balance(e.shares, e.payouts.map((p) => p.amount_cents));
  return map;
}

export const personMoney = async (id: number): Promise<PersonMoney> => (await peopleMoney()).get(id) ?? emptyMoney();
