import "server-only";
import { supabase } from "@/lib/supabase";
import { costCharges, type Span } from "@/lib/reports/range";
import type { CostInput, CostCategory } from "@/lib/schemas/costs";
import { todayHere } from "./schema";

/** Business costs that belong to no one sale: tools, subscriptions, ads. The Money report takes them off your share. */

export type Cost = CostInput & { id: number; category: CostCategory; created_at: string };

const COLUMNS = "id,label,category,amount_cents,repeats,started_on,ended_on,note,created_at";
const db = supabase;

function must<T>(result: { data: T | null; error: { message: string } | null }): T {
  if (result.error) throw new Error(result.error.message);
  return result.data as T;
}

const fromRow = (row: Cost): Cost => ({ ...row, amount_cents: Number(row.amount_cents) });

export async function listCosts(): Promise<Cost[]> {
  return (must(await db().from("crm_costs").select(COLUMNS).order("started_on", { ascending: false }).order("id", { ascending: false }).limit(2000)) as Cost[]).map(fromRow);
}

export async function saveCost(id: number | null, input: CostInput) {
  const row = { ...input, updated_at: new Date().toISOString() };
  if (id) must(await db().from("crm_costs").update(row).eq("id", id).select("id"));
  else must(await db().from("crm_costs").insert(row).select("id"));
}

export async function deleteCost(id: number) {
  must(await db().from("crm_costs").delete().eq("id", id));
}

export type CostCharge = { cost: Cost; day: string; amount: number };

/** Every charge of every cost in a span, a monthly cost once per month it was paid. */
export function chargesIn(costs: Cost[], span: Span, today = todayHere()): CostCharge[] {
  return costs.flatMap((cost) => costCharges(cost, span, today).map((day) => ({ cost, day, amount: cost.amount_cents })));
}

/** What a cost adds up to each month now: a monthly cost still running, or nothing. */
export const monthlyNow = (costs: Cost[], today = todayHere()) =>
  costs.filter((c) => c.repeats === "monthly" && c.started_on <= today && (!c.ended_on || c.ended_on >= today)).reduce((sum, c) => sum + c.amount_cents, 0);
