import { contractByToken, contractDoc } from "@/lib/crm/contracts";
import { crmConnected, getLead } from "@/lib/crm/db";
import { documentPdf, pdfName } from "@/lib/documents/pdf";
import { docBrand } from "@/lib/documents/store";

/** The client's copy of a contract as a PDF, signed once they've signed. Drafts don't open. */
export async function GET(_request: Request, { params }: { params: Promise<{ token: string }> }) {
  if (!crmConnected()) return new Response("Not found.", { status: 404 });
  const contract = await contractByToken((await params).token);
  if (!contract || contract.status === "draft") return new Response("Not found.", { status: 404 });
  const [lead, { look, details }] = await Promise.all([getLead(contract.lead_id), docBrand()]);
  const model = await contractDoc(contract, lead);
  const pdf = await documentPdf(model, look, details);
  return new Response(new Uint8Array(pdf), {
    headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${pdfName(model)}"`, "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex" },
  });
}
