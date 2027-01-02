import { crmConnected, getLead } from "@/lib/crm/db";
import { invoiceByToken, invoiceDoc, isPublic } from "@/lib/crm/invoices";
import { documentPdf, pdfName } from "@/lib/documents/pdf";
import { docBrand } from "@/lib/documents/store";

/** The client's invoice as a PDF, or their receipt once it's paid. Planned parts don't open. */
export async function GET(_request: Request, { params }: { params: Promise<{ token: string }> }) {
  if (!crmConnected()) return new Response("Not found.", { status: 404 });
  const invoice = await invoiceByToken((await params).token);
  if (!invoice || !isPublic(invoice)) return new Response("Not found.", { status: 404 });
  const [lead, { look, details }] = await Promise.all([getLead(invoice.lead_id), docBrand()]);
  const model = await invoiceDoc(invoice, lead);
  const pdf = await documentPdf(model, look, details);
  return new Response(new Uint8Array(pdf), {
    headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${pdfName(model)}"`, "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex" },
  });
}
