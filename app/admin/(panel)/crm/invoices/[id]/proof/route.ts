import { requireAdmin } from "@/lib/auth";
import { crmConnected } from "@/lib/crm/db";
import { invoiceProof } from "@/lib/crm/invoices";

/** The proof of payment you attached: only ever served here, behind your sign-in. */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const id = Number((await params).id);
  if (!crmConnected() || !Number.isInteger(id) || id <= 0) return new Response("Not found.", { status: 404 });
  const proof = await invoiceProof(id).catch(() => null);
  if (!proof) return new Response("Not found.", { status: 404 });
  return new Response(proof.file.stream, {
    headers: {
      "Content-Type": proof.type,
      "Content-Disposition": `inline; filename="${proof.name}"`,
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex",
      // A stored file never runs as a page, even if it were an unexpected type.
      "Content-Security-Policy": "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox",
    },
  });
}
