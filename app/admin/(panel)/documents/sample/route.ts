import { requireAdmin } from "@/lib/auth";
import { todayHere } from "@/lib/crm/schema";
import { fillDoc } from "@/lib/documents/fill";
import { SAMPLE_CLIENT, sampleProposal, sampleValues } from "@/lib/documents/kinds";
import { proposalModel } from "@/lib/documents/model";
import { documentPdf } from "@/lib/documents/pdf";
import { docBrand, getDocTemplates } from "@/lib/documents/store";

/** A sample proposal as a PDF, in the saved document look, with made-up client details. */
export async function GET() {
  await requireAdmin();
  const [{ look, details }, templates] = await Promise.all([docBrand(), getDocTemplates()]);
  const values = sampleValues(details.name);
  const model = proposalModel(sampleProposal(fillDoc(templates.proposal_intro.body, values), fillDoc(templates.proposal_terms.body, values)), SAMPLE_CLIENT, todayHere());
  const pdf = await documentPdf(model, look, details);
  return new Response(new Uint8Array(pdf), { headers: { "Content-Type": "application/pdf", "Content-Disposition": 'inline; filename="Sample proposal.pdf"', "Cache-Control": "no-store" } });
}
