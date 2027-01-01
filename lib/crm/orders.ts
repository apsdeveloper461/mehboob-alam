import "server-only";
import type { OrderInput } from "@/lib/schemas/money";
import { addSalePayment, createSale } from "./sales";
import { createLead } from "./db";
import { getPerson } from "./people";
import type { Source } from "./schema";

/**
 * Logs an order from Fiverr or Upwork in one step (plan phase 7): the buyer
 * becomes a won lead brought by the platform, then its sale is recorded, so
 * the platform's fee comes off on its own. The price waits as a payment (in
 * whole dollars, rounded up) to mark paid when the platform releases it.
 */
export async function logOrder(input: OrderInput): Promise<number> {
  const platform = await getPerson(input.platform_id);
  if (!platform || platform.role !== "platform") throw new Error("Pick Fiverr, Upwork or another platform from Team and partners.");
  const source: Source = /fiverr/i.test(platform.name) ? "fiverr" : /upwork/i.test(platform.name) ? "upwork" : "other";
  const ref = input.order_ref ? ` (order ${input.order_ref})` : "";

  const leadId = await createLead(
    {
      name: input.name,
      business: input.business,
      country: input.country,
      source,
      brought_by: platform.id,
      stage: "won",
      package: input.package,
      value_usd: Math.round(input.price_cents / 100),
      next_step: "Start the work",
      next_step_on: input.closed_on,
    },
    { kind: "note", body: `Order on ${platform.name}${ref}: ${input.title}.${input.note ? `\n\n${input.note}` : ""}` },
  );
  const saleId = await createSale(leadId, {
    title: input.title,
    price_cents: input.price_cents,
    closed_on: input.closed_on,
    package: input.package,
    payment_method_id: input.payment_method_id,
    note: input.note,
  });
  await addSalePayment(saleId, { label: `${platform.name} order${ref}`, amount_usd: Math.ceil(input.price_cents / 100), due_on: "", status: "planned" });
  return saleId;
}
