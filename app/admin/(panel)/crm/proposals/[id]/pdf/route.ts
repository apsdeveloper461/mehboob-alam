import { requireAdmin } from "@/lib/auth";
import { getProposal, proposalDoc } from "@/lib/crm/after-sale";
import { crmConnected, getLead } from "@/lib/crm/db";
import { documentPdf, pdfName } from "@/lib/documents/pdf";
import { docBrand } from "@/lib/documents/store";

/** A proposal's PDF for you, drafts included. */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const id = Number((await params).id);
  if (!crmConnected() || !Number.isInteger(id) || id <= 0) return new Response("Not found.", { status: 404 });
  const proposal = await getProposal(id);
  const lead = proposal && (await getLead(proposal.lead_id));
  if (!proposal || !lead) return new Response("Not found.", { status: 404 });
  const { look, details } = await docBrand();
  const model = proposalDoc(proposal, lead);
  const pdf = await documentPdf(model, look, details);
  return new Response(new Uint8Array(pdf), { headers: { "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="${pdfName(model)}"`, "Cache-Control": "no-store" } });
}
