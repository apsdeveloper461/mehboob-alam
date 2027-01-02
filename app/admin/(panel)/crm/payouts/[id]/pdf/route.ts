import { requireAdmin } from "@/lib/auth";
import { crmConnected } from "@/lib/crm/db";
import { getPayout, payoutPdf } from "@/lib/crm/payouts";
import { getPerson } from "@/lib/crm/people";

/** A payout receipt's PDF, for you. */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const id = Number((await params).id);
  if (!crmConnected() || !Number.isInteger(id) || id <= 0) return new Response("Not found.", { status: 404 });
  const payout = await getPayout(id).catch(() => null);
  const person = payout ? await getPerson(payout.person_id) : null;
  if (!payout || !person) return new Response("Not found.", { status: 404 });
  const pdf = await payoutPdf(payout, person);
  return new Response(new Uint8Array(pdf.content), { headers: { "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="${pdf.filename}"`, "Cache-Control": "no-store" } });
}
