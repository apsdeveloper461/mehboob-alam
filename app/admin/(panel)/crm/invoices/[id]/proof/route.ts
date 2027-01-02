import { requireAdmin } from "@/lib/auth";
import { crmConnected } from "@/lib/crm/db";
import { invoiceProof } from "@/lib/crm/invoices";
import { proofResponse } from "@/lib/proof-response";

/** The proof of payment you attached: only ever served here, behind your sign-in. */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const id = Number((await params).id);
  if (!crmConnected() || !Number.isInteger(id) || id <= 0) return new Response("Not found.", { status: 404 });
  return proofResponse(await invoiceProof(id).catch(() => null));
}
