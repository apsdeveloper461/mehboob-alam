import Link from "next/link";
import { notFound } from "next/navigation";
import { PageTitle } from "@/components/admin/panel";
import { CrmSetup } from "@/components/admin/crm/bits";
import { InvoiceEditor } from "@/components/admin/documents/invoice-editor";
import { InvoiceStatus } from "@/components/admin/documents/invoice-list";
import { requireAdmin } from "@/lib/auth";
import { getPayment, invoiceUrl } from "@/lib/crm/after-sale";
import { clientOf } from "@/lib/crm/contracts";
import { crmConnected, getLead } from "@/lib/crm/db";
import { invoiceFill } from "@/lib/crm/invoices";
import { getJourneySettings } from "@/lib/crm/journey-steps";
import { mailReady } from "@/lib/crm/mail";
import { todayHere } from "@/lib/crm/schema";
import { docBrand, getDocTemplates } from "@/lib/documents/store";
import { usd } from "@/lib/documents/model";

export const metadata = { title: "Invoice" };

export default async function InvoicePage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  if (!crmConnected()) return <CrmSetup />;
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) notFound();
  const invoice = await getPayment(id).catch(() => null);
  if (!invoice) notFound();
  const [lead, { look, details }, templates, steps] = await Promise.all([getLead(invoice.lead_id), docBrand(), getDocTemplates(), getJourneySettings()]);
  if (!lead) notFound();
  const fill = await invoiceFill(invoice, lead);
  const canSend = !mailReady() ? "mail-off" : !lead.email ? "Add their email address on the lead first." : null;
  const today = todayHere();

  return (
    <>
      <PageTitle title={`${invoice.invoice_no ?? "Planned payment"}: ${usd(invoice.amount_usd)}`}>
        <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <InvoiceStatus invoice={invoice} today={today} />
          <span>
            {invoice.label} for{" "}
            <Link href={`/admin/crm/leads/${lead.id}#payments`} className="font-medium text-foreground underline-offset-4 hover:underline">
              {[lead.name, lead.business].filter(Boolean).join(", ")}
            </Link>
          </span>
          {invoice.sale_id && (
            <Link href={`/admin/crm/sales/${invoice.sale_id}`} className="underline-offset-4 hover:underline">
              Its sale{fill.title ? `: ${fill.title}` : ""}
            </Link>
          )}
          {canSend === "mail-off" && invoice.status === "invoiced" && !invoice.sent_at && <span>Email isn&apos;t set up yet: mark it as sent, then share their link yourself.</span>}
        </span>
      </PageTitle>
      <InvoiceEditor
        id={invoice.id}
        invoice={invoice}
        client={clientOf(lead)}
        myName={details.name}
        title={fill.title}
        methods={fill.methods}
        notes={fill.notes}
        receiptNote={templates.receipt_note.body}
        look={look}
        details={details}
        today={today}
        url={invoiceUrl(invoice)}
        mail={fill.mail}
        canSend={canSend}
        tick={steps.receiptOnPaid}
      />
    </>
  );
}
