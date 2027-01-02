import { notFound } from "next/navigation";
import { FileDownIcon } from "lucide-react";
import { DocumentSheet } from "@/components/documents/sheet";
import { isAdmin } from "@/lib/auth";
import { crmConnected, getLead } from "@/lib/crm/db";
import { invoiceByToken, invoiceDoc, invoiceViewed, isPublic } from "@/lib/crm/invoices";
import { formatDay } from "@/lib/crm/schema";
import { palette } from "@/lib/documents/look";
import { docBrand } from "@/lib/documents/store";
import { SaysPaid } from "./paid";

export const metadata = { title: "Invoice", robots: { index: false, follow: false } };

/** The page a client gets from an invoice email: the invoice with how to pay, a PDF, and "I've paid". Paid, it's their receipt. */
export default async function InvoicePage({ params }: { params: Promise<{ token: string }> }) {
  if (!crmConnected()) notFound();
  const { token } = await params;
  const invoice = await invoiceByToken(token);
  if (!invoice || !isPublic(invoice)) notFound();
  // Opening your own link to check it doesn't count as the client reading it.
  if (!(await isAdmin())) await invoiceViewed(invoice);
  const [lead, { look, details }] = await Promise.all([getLead(invoice.lead_id), docBrand()]);
  const model = await invoiceDoc(invoice, lead);
  const c = palette(look);
  const paid = invoice.status === "paid";
  const card = `mx-auto mt-6 w-full max-w-[820px] border bg-white px-[7%] py-8 ${look.rounded ? "rounded-2xl" : "rounded-sm"}`;

  return (
    <main className="min-h-dvh px-3 pb-20 pt-6 sm:px-6 sm:pt-10" style={{ background: c.panel, color: c.ink, colorScheme: "light" }} data-theme="light">
      <div className="mx-auto mb-4 flex w-full max-w-[820px] justify-end">
        <a
          href={`/invoice/${token}/pdf`}
          className={`inline-flex items-center gap-2 border bg-white px-4 py-2 text-sm font-semibold ${look.rounded ? "rounded-lg" : "rounded-sm"}`}
          style={{ borderColor: c.line, color: c.ink }}
        >
          <FileDownIcon className="size-4" aria-hidden="true" />
          {paid ? "Download the receipt" : "Download the PDF"}
        </a>
      </div>
      <DocumentSheet model={model} look={look} details={details} />
      {invoice.status === "invoiced" && (
        <section aria-labelledby="paid-heading" className={card} style={{ borderColor: c.line }}>
          <h2 id="paid-heading" className="text-2xl font-extrabold">
            {invoice.client_says_paid_at ? "Thank you" : "Paid already?"}
          </h2>
          <div className="mt-4 text-lg">
            {invoice.client_says_paid_at ? (
              <p role="status">You told me you paid on {formatDay(invoice.client_says_paid_at.slice(0, 10))}. I&apos;ll check it arrived and send your receipt; this page will say Paid.</p>
            ) : (
              <>
                <p className="mb-5" style={{ color: c.soft }}>
                  Once you&apos;ve sent the payment, press the button so I know to look for it. Your receipt follows once it arrives.
                </p>
                <SaysPaid token={invoice.token} ink={c.ink} line={c.line} rounded={look.rounded} />
              </>
            )}
          </div>
        </section>
      )}
    </main>
  );
}
