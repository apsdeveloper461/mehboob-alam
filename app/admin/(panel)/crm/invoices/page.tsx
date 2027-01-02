import { BadgeCheck, CircleDollarSign, HandCoins, TriangleAlert } from "lucide-react";
import { PageTitle } from "@/components/admin/panel";
import { CrmSetup } from "@/components/admin/crm/bits";
import { InvoiceTable } from "@/components/admin/documents/invoice-list";
import { StatCard, StatGrid } from "@/components/blocks/page";
import { requireAdmin } from "@/lib/auth";
import { crmConnected } from "@/lib/crm/db";
import { listInvoices } from "@/lib/crm/invoices";
import { todayHere } from "@/lib/crm/schema";
import { invoiceLate, usd } from "@/lib/documents/model";

export const metadata = { title: "Invoices" };

export default async function InvoicesPage({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  await requireAdmin();
  if (!crmConnected()) return <CrmSetup />;
  const [invoices, { show }] = await Promise.all([listInvoices(), searchParams]);
  const today = todayHere();
  const month = today.slice(0, 7);
  const sum = (list: typeof invoices) => usd(list.reduce((total, p) => total + p.amount_usd, 0));
  const owed = invoices.filter((p) => p.status === "invoiced");
  const late = owed.filter((p) => invoiceLate(p, today));
  const saysPaid = owed.filter((p) => p.client_says_paid_at);
  const paidMonth = invoices.filter((p) => p.status === "paid" && p.paid_on?.startsWith(month));
  const planned = invoices.filter((p) => p.status === "planned");

  return (
    <>
      <PageTitle title="Invoices">
        What&apos;s owed, what&apos;s late and what came in. Each invoice has its own page for the client with how to pay; once you mark it paid, it&apos;s their receipt. Money is paid outside the
        site.
      </PageTitle>
      <StatGrid className="mb-6">
        <StatCard
          icon={CircleDollarSign}
          label="Owed to you"
          value={sum(owed)}
          detail={`${owed.length} invoice${owed.length === 1 ? "" : "s"}${planned.length ? `, ${sum(planned)} still to invoice` : ""}`}
          href="/admin/crm/invoices?show=open"
        />
        <StatCard icon={TriangleAlert} label="Late" value={sum(late)} detail={late.length ? "A reminder draft waits in Approve emails" : "Nothing late"} href="/admin/crm/invoices?show=late" />
        <StatCard
          icon={HandCoins}
          label="Client says paid"
          value={String(saysPaid.length)}
          detail={saysPaid.length ? "Check the money arrived, then mark them paid" : "Nobody waiting for you"}
          href="/admin/crm/invoices?show=says_paid"
        />
        <StatCard icon={BadgeCheck} label="Paid this month" value={sum(paidMonth)} detail={`${paidMonth.length} payment${paidMonth.length === 1 ? "" : "s"}`} href="/admin/crm/invoices?show=paid" />
      </StatGrid>
      <InvoiceTable key={show ?? ""} invoices={invoices} today={today} initial={show ?? (saysPaid.length ? "says_paid" : owed.length ? "open" : "all")} />
    </>
  );
}
