import { proposalByToken, proposalDoc } from "@/lib/crm/after-sale";
import { crmConnected, getLead } from "@/lib/crm/db";
import { documentPdf, pdfName } from "@/lib/documents/pdf";
import { docBrand } from "@/lib/documents/store";

/** The client's copy of a proposal as a PDF. Drafts and withdrawn proposals don't open. */
export async function GET(_request: Request, { params }: { params: Promise<{ token: string }> }) {
  if (!crmConnected()) return new Response("Not found.", { status: 404 });
  const proposal = await proposalByToken((await params).token);
  if (!proposal || proposal.status === "draft" || proposal.status === "withdrawn") return new Response("Not found.", { status: 404 });
  const lead = await getLead(proposal.lead_id);
  if (!lead) return new Response("Not found.", { status: 404 });
  const { look, details } = await docBrand();
  const model = proposalDoc(proposal, lead);
  const pdf = await documentPdf(model, look, details);
  return new Response(new Uint8Array(pdf), {
    headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${pdfName(model)}"`, "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex" },
  });
}
