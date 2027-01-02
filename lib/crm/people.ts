import "server-only";
import { supabase } from "@/lib/supabase";
import type { AddShareInput, PersonInput, ShareInput } from "@/lib/schemas/people";
import { todayHere } from "./schema";
import { shareAmount, ZERO_RULE, type Cover, type OwedWhen, type PaidRole, type Part, type Role, type Rule, type WorkStatus } from "./money";

/**
 * People who earn from sales (plan phase 2): partners, salespeople, developers and
 * helpers, and platforms. Each role has a default pay rule; a person can have their
 * own. When someone is put on a sale, the rule in force is copied onto it.
 */

const db = supabase;

function must<T>(result: { data: T | null; error: { message: string } | null }): T {
  if (result.error) throw new Error(result.error.message);
  return result.data as T;
}

/* ---------------------------------------------------------------- People */

export type Person = {
  id: number;
  name: string;
  email: string;
  role: Role;
  job_title: string;
  active: boolean;
  rule: Rule | null;
  fee_bp: number | null;
  note: string;
  /** Whether they can sign in to /portal. */
  portal_access: boolean;
  created_at: string;
};
const PERSON_COLUMNS = "id,name,email,role,job_title,active,rule,fee_bp,note,portal_access,created_at";

export const listPeople = async () => must(await db().from("crm_people").select(PERSON_COLUMNS).order("active", { ascending: false }).order("name")) as Person[];

/** Just what the lead form's dropdowns need. */
export const peopleChoices = async () => (await listPeople()).map(({ id, name, role, active }) => ({ id, name, role, active }));

export const getPerson = async (id: number) => must(await db().from("crm_people").select(PERSON_COLUMNS).eq("id", id).maybeSingle()) as Person | null;

const friendly = (message: string) => {
  if (/crm_people_email_role_idx|duplicate key/i.test(message)) return "Someone with that email already has that role.";
  if (/foreign key|violates/i.test(message)) return "They're on sales or have payouts, so they can't be deleted. Untick Active instead, to keep their history.";
  return message;
};

/** Adds a person, or saves one. Returns their id. */
export async function savePerson(id: number | null, input: PersonInput): Promise<number> {
  const row: Record<string, unknown> = { ...input, email: input.email.toLowerCase() };
  if (input.role === "platform") row.rule = null;
  else row.fee_bp = null;
  const result = id
    ? await db().from("crm_people").update({ ...row, updated_at: new Date().toISOString() }).eq("id", id).select("id").single()
    : await db().from("crm_people").insert(row).select("id").single();
  if (result.error) throw new Error(friendly(result.error.message));
  return (result.data as { id: number }).id;
}

export async function deletePerson(id: number) {
  const result = await db().from("crm_people").delete().eq("id", id).select("id");
  if (result.error) throw new Error(friendly(result.error.message));
}

/** Their own rule, or null to follow their role's. */
export async function savePersonRule(id: number, rule: Rule | null) {
  must(await db().from("crm_people").update({ rule, updated_at: new Date().toISOString() }).eq("id", id).neq("role", "platform").select("id"));
}

/** Leads a person brought (partners, platforms) or works (salespeople), newest first. */
export async function leadsFor(person: Pick<Person, "id" | "role">) {
  const column = person.role === "salesperson" ? "assigned_to" : "brought_by";
  return must(await db().from("crm_leads").select("id,name,business,stage,value_usd,created_at").eq(column, person.id).order("created_at", { ascending: false }).limit(200)) as { id: number; name: string; business: string; stage: string; value_usd: number; created_at: string }[];
}

/* ------------------------------------------------------------ Role rules */

export type RoleRule = { rule: Rule | null; owed_when: OwedWhen };
export type RoleRules = Record<PaidRole, RoleRule>;

/** Until you set them, roles have no rule. Developers are owed on delivery, the others as the client pays. */
export async function getRoleRules(): Promise<RoleRules> {
  const rows = must(await db().from("crm_role_rules").select("role,rule,owed_when")) as { role: PaidRole; rule: Rule; owed_when: OwedWhen }[];
  const rules: RoleRules = {
    partner: { rule: null, owed_when: "as_client_pays" },
    salesperson: { rule: null, owed_when: "as_client_pays" },
    developer: { rule: null, owed_when: "on_delivery" },
  };
  for (const row of rows) rules[row.role] = { rule: row.rule, owed_when: row.owed_when };
  return rules;
}

export async function saveRoleRule(role: PaidRole, rule: Rule, owedWhen: OwedWhen) {
  must(await db().from("crm_role_rules").upsert({ role, rule, owed_when: owedWhen, updated_at: new Date().toISOString() }).select("role"));
}

/** The rule a person is paid by now: their own, else their role's. */
export function ruleFor(person: Pick<Person, "role" | "rule">, rules: RoleRules): { rule: Rule | null; own: boolean; owed_when: OwedWhen } {
  if (person.role === "platform") return { rule: null, own: false, owed_when: "as_client_pays" };
  const role = rules[person.role];
  return { rule: person.rule ?? role.rule, own: person.rule != null, owed_when: role.owed_when };
}

/* ---------------------------------------------------------------- Shares */

export type SaleShare = {
  id: number;
  sale_id: number;
  person_id: number;
  part: Part;
  rule: Rule;
  amount_cents: number | null;
  owed_when: OwedWhen;
  work: string;
  due_on: string | null;
  status: WorkStatus;
  delivered_on: string | null;
  person: { name: string; role: Role; job_title: string } | null;
};
export const SHARE_COLUMNS = "id,sale_id,person_id,part,rule,amount_cents,owed_when,work,due_on,status,delivered_on,person:crm_people(name,role,job_title)";

export const shareFromRow = (row: SaleShare): SaleShare => ({ ...row, amount_cents: row.amount_cents == null ? null : Number(row.amount_cents) });

export type WorkItem = SaleShare & { amount: number; sale_title: string; price_cents: number; lead_id: number; lead_name: string };

/** Every job given to developers and helpers, with the sale it belongs to and what it pays. */
export async function listWork(): Promise<WorkItem[]> {
  const rows = must(
    await db().from("crm_sale_shares").select(`${SHARE_COLUMNS},sale:crm_sales(title,price_cents,lead_id,lead:crm_leads(name))`).eq("part", "work").order("created_at", { ascending: false }).limit(1000),
  ) as unknown as (SaleShare & { sale: { title: string; price_cents: number; lead_id: number; lead: { name: string } | null } | null })[];
  return rows.map(({ sale, ...row }) => {
    const share = shareFromRow(row);
    const price = Number(sale?.price_cents ?? 0);
    return { ...share, amount: share.amount_cents ?? shareAmount(share.rule, price, price), sale_title: sale?.title ?? "", price_cents: price, lead_id: sale?.lead_id ?? 0, lead_name: sale?.lead?.name ?? "" };
  });
}

/** Puts someone on a sale with the rule they're paid by today. Work is paid on delivery by default. */
export async function addShare(saleId: number, input: AddShareInput) {
  const person = await getPerson(input.person_id);
  if (!person) throw new Error("That person no longer exists.");
  if (person.role === "platform") throw new Error("Platforms take a fee instead. Add it as a platform fee line.");
  const rules = await getRoleRules();
  const { rule, owed_when } = ruleFor(person, rules);
  const result = await db()
    .from("crm_sale_shares")
    .insert({
      sale_id: saleId,
      person_id: person.id,
      part: input.part,
      rule: rule ?? ZERO_RULE,
      amount_cents: input.amount_cents,
      owed_when: input.part === "work" ? rules.developer.owed_when : owed_when,
      work: input.work,
      due_on: input.due_on || null,
    })
    .select("id");
  if (result.error) throw new Error(/duplicate key/i.test(result.error.message) ? `${person.name} is already on this sale for that.` : result.error.message);
}

/** Saves a share. Marking work delivered notes the day; moving it back clears it. */
export async function updateShare(id: number, input: ShareInput) {
  const current = must(await db().from("crm_sale_shares").select("status,delivered_on").eq("id", id).maybeSingle()) as { status: WorkStatus; delivered_on: string | null } | null;
  if (!current) throw new Error("That share no longer exists.");
  const delivered_on = input.status === "delivered" ? (current.delivered_on ?? todayHere()) : null;
  must(await db().from("crm_sale_shares").update({ amount_cents: input.amount_cents, work: input.work, due_on: input.due_on || null, status: input.status, delivered_on }).eq("id", id).select("id"));
}

/** Moves a job on: not started, in progress or delivered (dated today the first time). */
export async function setShareStatus(id: number, status: WorkStatus) {
  const current = must(await db().from("crm_sale_shares").select("part,delivered_on").eq("id", id).maybeSingle()) as { part: Part; delivered_on: string | null } | null;
  if (!current || current.part !== "work") throw new Error("That job no longer exists.");
  must(await db().from("crm_sale_shares").update({ status, delivered_on: status === "delivered" ? (current.delivered_on ?? todayHere()) : null }).eq("id", id).select("id"));
}

/** Copies the person's current rule onto the share, for a rule set after they were added. */
export async function refreshShareRule(id: number) {
  const share = must(await db().from("crm_sale_shares").select("person_id,part").eq("id", id).maybeSingle()) as { person_id: number; part: Part } | null;
  if (!share) throw new Error("That share no longer exists.");
  const person = await getPerson(share.person_id);
  if (!person) throw new Error("That person no longer exists.");
  const rules = await getRoleRules();
  const { rule } = ruleFor(person, rules);
  if (!rule) throw new Error(`There's no pay rule for ${person.name} yet. Set one on their page or under Pay rules.`);
  must(await db().from("crm_sale_shares").update({ rule }).eq("id", id).select("id"));
}

export async function deleteShare(id: number) {
  must(await db().from("crm_sale_shares").delete().eq("id", id).select("id"));
}

/**
 * The people a new sale starts with, from its lead: the partner who brought it and
 * the salesperson working it. A platform that brought it adds its fee as a line instead.
 */
export async function startingPeople(leadId: number): Promise<{ shares: AddShareInput[]; platform: Person | null }> {
  const lead = must(await db().from("crm_leads").select("brought_by,assigned_to").eq("id", leadId).maybeSingle()) as { brought_by: number | null; assigned_to: number | null } | null;
  if (!lead) return { shares: [], platform: null };
  const ids = [lead.brought_by, lead.assigned_to].filter((id): id is number => id != null);
  if (!ids.length) return { shares: [], platform: null };
  const people = must(await db().from("crm_people").select(PERSON_COLUMNS).in("id", ids)) as Person[];
  const byId = new Map(people.map((p) => [p.id, p]));
  const shares: AddShareInput[] = [];
  let platform: Person | null = null;
  const brought = lead.brought_by ? byId.get(lead.brought_by) : undefined;
  if (brought?.role === "platform") platform = brought;
  else if (brought) shares.push({ person_id: brought.id, part: "brought", amount_cents: null, work: "", due_on: "" });
  const closer = lead.assigned_to ? byId.get(lead.assigned_to) : undefined;
  if (closer && closer.role !== "platform" && closer.id !== brought?.id) shares.push({ person_id: closer.id, part: "closed", amount_cents: null, work: "", due_on: "" });
  return { shares, platform };
}

/* --------------------------------------------------------------- Payouts */

/**
 * Money you paid someone. Each has a numbered receipt at /payout/[token] with their balance as it
 * stood when you paid (see lib/crm/payouts.ts). `note` is yours alone; `notes` are the words on
 * their receipt, empty while they follow your template.
 */
export type Payout = {
  id: number;
  person_id: number;
  amount_cents: number;
  paid_on: string;
  method: string;
  note: string;
  created_at: string;
  receipt_no: string | null;
  token: string;
  proof_path: string | null;
  owed_before_cents: number | null;
  owed_after_cents: number | null;
  ahead_cents: number | null;
  covers: Cover[];
  notes: string | null;
  sent_at: string | null;
  viewed_at: string | null;
};
export const PAYOUT_COLUMNS =
  "id,person_id,amount_cents,paid_on,method,note,created_at,receipt_no,token,proof_path,owed_before_cents,owed_after_cents,ahead_cents,covers,notes,sent_at,viewed_at";
const cents = (v: number | null) => (v == null ? null : Number(v));
export const payoutFromRow = (row: Payout): Payout => ({
  ...row,
  amount_cents: Number(row.amount_cents),
  owed_before_cents: cents(row.owed_before_cents),
  owed_after_cents: cents(row.owed_after_cents),
  ahead_cents: cents(row.ahead_cents),
  covers: Array.isArray(row.covers) ? row.covers.map((c) => ({ label: String(c.label), cents: Number(c.cents) })) : [],
});

export async function listPayouts(personId?: number): Promise<Payout[]> {
  let query = db().from("crm_payouts").select(PAYOUT_COLUMNS).order("paid_on", { ascending: false }).order("id", { ascending: false }).limit(2000);
  if (personId) query = query.eq("person_id", personId);
  return (must(await query) as Payout[]).map(payoutFromRow);
}

