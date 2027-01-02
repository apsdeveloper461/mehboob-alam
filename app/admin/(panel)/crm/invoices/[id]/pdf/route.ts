import { requireAdmin } from "@/lib/auth";
import { getPayment } from "@/lib/crm/after-sale";
import { crmConnected, getLead } from "@/lib/crm/db";
import { invoiceDoc } from "@/lib/crm/invoices";
import { documentPdf, pdfName } from "@/lib/documents/pdf";
import { docBrand } from "@/lib/documents/store";

/** An invoice's PDF for you, planned parts included; the receipt once it's paid. */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const id = Number((await params).id);
  if (!crmConnected() || !Number.isInteger(id) || id <= 0) return new Response("Not found.", { status: 404 });
  const invoice = await getPayment(id).catch(() => null);
  if (!invoice) return new Response("Not found.", { status: 404 });
  const [lead, { look, details }] = await Promise.all([getLead(invoice.lead_id), docBrand()]);
  const model = await invoiceDoc(invoice, lead);
  const pdf = await documentPdf(model, look, details);
  return new Response(new Uint8Array(pdf), { headers: { "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="${pdfName(model)}"`, "Cache-Control": "no-store" } });
}
