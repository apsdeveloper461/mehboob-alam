import { StatCard } from "@/components/blocks/page";
import { PageTitle } from "@/components/admin/panel";
import { CrmSetup, CrmTabs } from "@/components/admin/crm/bits";
import { PaymentsTable } from "@/components/admin/crm/payments-table";
import { StatGrid } from "@/components/blocks/page";
import { requireAdmin } from "@/lib/auth";
import { allPayments, isLate } from "@/lib/crm/after-sale";
import { crmConnected } from "@/lib/crm/db";
import { todayHere, usd } from "@/lib/crm/schema";

export const metadata = { title: "Payments" };

export default async function PaymentsPage() {
  await requireAdmin();
  if (!crmConnected()) return <CrmSetup />;
  const payments = await allPayments();
  const today = todayHere();
  const month = today.slice(0, 7);
  const sum = (list: typeof payments) => list.reduce((total, p) => total + p.amount_usd, 0);
  const late = payments.filter((p) => isLate(p, today));
  const owed = payments.filter((p) => p.status === "invoiced");
  const planned = payments.filter((p) => p.status === "planned");
  const paidMonth = payments.filter((p) => p.status === "paid" && p.paid_on?.startsWith(month));

  return (
    <>
      <PageTitle title="Payments">What&rsquo;s owed, what&rsquo;s late and what came in. Money is taken outside the site; this keeps track and drafts reminders.</PageTitle>
      <CrmTabs current="pipeline" />
      <StatGrid className="mb-6">
        <StatCard label="Owed now" value={usd(sum(owed))} detail={`${owed.length} invoice${owed.length === 1 ? "" : "s"}`} />
        <StatCard label="Late" value={usd(sum(late))} detail={late.length ? "A reminder draft waits in Approve emails" : "Nothing late"} />
        <StatCard label="Still to invoice" value={usd(sum(planned))} detail="Planned parts of accepted work" />
        <StatCard label="Paid this month" value={usd(sum(paidMonth))} detail={`${paidMonth.length} payment${paidMonth.length === 1 ? "" : "s"}`} />
      </StatGrid>
      <PaymentsTable payments={payments} today={today} />
    </>
  );
}
