import { requireAdmin } from "@/lib/auth";
import { contractDoc, getContract } from "@/lib/crm/contracts";
import { crmConnected, getLead } from "@/lib/crm/db";
import { documentPdf, pdfName } from "@/lib/documents/pdf";
import { docBrand } from "@/lib/documents/store";

/** A contract's PDF for you, drafts included. */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const id = Number((await params).id);
  if (!crmConnected() || !Number.isInteger(id) || id <= 0) return new Response("Not found.", { status: 404 });
  const contract = await getContract(id);
  if (!contract) return new Response("Not found.", { status: 404 });
  const [lead, { look, details }] = await Promise.all([getLead(contract.lead_id), docBrand()]);
  const model = await contractDoc(contract, lead);
  const pdf = await documentPdf(model, look, details);
  return new Response(new Uint8Array(pdf), { headers: { "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="${pdfName(model)}"`, "Cache-Control": "no-store" } });
}
