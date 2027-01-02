import { crmConnected } from "@/lib/crm/db";
import { portalPayoutProof } from "@/lib/crm/payouts";
import { requirePortal } from "@/lib/portal/auth";
import { proofResponse } from "@/lib/proof-response";

/** The proof of a payout, for the person it was paid to, signed in to the portal. Nobody else gets it. */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await requirePortal();
  const id = Number((await params).id);
  if (!crmConnected() || !Number.isInteger(id) || id <= 0) return new Response("Not found.", { status: 404 });
  return proofResponse(
    await portalPayoutProof(
      id,
      user.people.map((p) => p.id),
    ).catch(() => null),
  );
}
