import { crmConnected } from "@/lib/crm/db";
import { payoutByToken, payoutPdf } from "@/lib/crm/payouts";
import { getPerson } from "@/lib/crm/people";

/** The receipt as a PDF, for the person you paid. */
export async function GET(_request: Request, { params }: { params: Promise<{ token: string }> }) {
  if (!crmConnected()) return new Response("Not found.", { status: 404 });
  const payout = await payoutByToken((await params).token);
  const person = payout ? await getPerson(payout.person_id) : null;
  if (!payout || !person) return new Response("Not found.", { status: 404 });
  const pdf = await payoutPdf(payout, person);
  return new Response(new Uint8Array(pdf.content), {
    headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${pdf.filename}"`, "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex" },
  });
}
