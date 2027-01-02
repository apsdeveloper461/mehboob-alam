import Link from "next/link";
import { notFound } from "next/navigation";
import { saveSaleAction } from "@/app/admin/money-actions";
import { PageTitle } from "@/components/admin/panel";
import { CrmSetup } from "@/components/admin/crm/bits";
import { AddSalePayment, DeleteSale, Ledger, SaleForm, SaleLines } from "@/components/admin/crm/money-ui";
import { PaymentRows } from "@/components/admin/crm/sale-ui";
import { SaleShares } from "@/components/admin/crm/people-ui";
import { listPeople } from "@/lib/crm/people";
import { Section } from "@/components/blocks/page";
import { requireAdmin } from "@/lib/auth";
import { getOffer } from "@/lib/content";
import { crmConnected } from "@/lib/crm/db";
import { mailReady } from "@/lib/crm/mail";
import { getJourneySettings } from "@/lib/crm/journey-steps";
import { getSale, listMethods, salePayments } from "@/lib/crm/sales";
import { formatDay, todayHere } from "@/lib/crm/schema";
import { packagesOf } from "@/lib/offer";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  if (!crmConnected() || !Number.isSafeInteger(id)) return { title: "Sale" };
  return { title: (await getSale(id))?.title ?? "Sale" };
}

export default async function SalePage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  if (!crmConnected()) return <CrmSetup />;
  const id = Number((await params).id);
  if (!Number.isSafeInteger(id) || id < 1) notFound();
  const sale = await getSale(id);
  if (!sale) notFound();
  const [payments, methods, offer, people, steps] = await Promise.all([salePayments(id), listMethods(), getOffer(), listPeople(), getJourneySettings()]);

  return (
    <>
      <PageTitle title={sale.title} actions={<DeleteSale id={sale.id} title={sale.title} />}>
        <Link href={`/admin/crm/leads/${sale.lead_id}`} className="font-medium underline underline-offset-4">
          {sale.lead_name}
          {sale.lead_business ? `, ${sale.lead_business}` : ""}
        </Link>
        {`. Closed ${formatDay(sale.closed_on)}${sale.method ? `, paid through ${sale.method.name}` : ""}.`}
      </PageTitle>
      <div className="mb-6 grid items-start gap-6 lg:grid-cols-2">
        <Section title="Where the money goes" description="From what the client pays to what's left for you.">
          <Ledger breakdown={sale.money} paidCents={sale.paid_cents} />
        </Section>
        <Section title="Fees, taxes and costs" description="Each sale has its own. Lines from your defaults can be changed here for this sale only.">
          <SaleLines saleId={sale.id} lines={sale.lines} priceCents={sale.price_cents} />
        </Section>
      </div>
      <Section id="people" title="People on this sale" description="The partner who brought the client, whoever closed the sale, and anyone who did the work. Work comes off before net profit; commissions after." className="mb-6">
        <SaleShares saleId={sale.id} shares={sale.shares} people={people.map(({ id, name, role, active }) => ({ id, name, role, active }))} />
      </Section>
      <Section id="payments" title="Payments" description="What the client has been invoiced for this sale, and what came in." className="mb-6">
        <PaymentRows payments={payments} today={todayHere()} receipt={mailReady() ? null : "Email isn't set up yet, so no receipt can be emailed."} tick={steps.receiptOnPaid} />
        <div className="mt-5 border-t pt-5">
          <AddSalePayment saleId={sale.id} />
        </div>
      </Section>
      <Section title="Details" description="Choosing how it's paid fills in that method's fees. Lines you changed by hand stay.">
        <SaleForm action={saveSaleAction.bind(null, sale.id)} sale={sale} methods={methods} packages={packagesOf(offer).map((p) => p.name)} submitLabel="Save" />
      </Section>
    </>
  );
}
