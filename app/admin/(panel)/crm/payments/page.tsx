import { Stat } from "@/components/admin/charts";
import { PageTitle } from "@/components/admin/panel";
import { CrmSetup, CrmTabs } from "@/components/admin/crm/bits";
import { PaymentRows } from "@/components/admin/crm/sale-ui";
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
  const open = [...late, ...owed.filter((p) => !isLate(p, today)), ...planned];
  const paid = payments.filter((p) => p.status === "paid").sort((a, b) => (b.paid_on ?? "").localeCompare(a.paid_on ?? "")).slice(0, 30);

  return (
    <>
      <PageTitle title="Payments">What&rsquo;s owed, what&rsquo;s late and what came in. Money is taken outside the site; this keeps track and drafts reminders.</PageTitle>
      <CrmTabs current="pipeline" />
      <section className="mb-6 grid gap-5 rounded-lg bg-paper p-5 sm:grid-cols-2 md:p-7 xl:grid-cols-4">
        <Stat label="Owed now" value={usd(sum(owed))} detail={`${owed.length} invoice${owed.length === 1 ? "" : "s"}`} />
        <Stat label="Late" value={usd(sum(late))} detail={late.length ? "A reminder draft waits in Approve emails" : "Nothing late"} />
        <Stat label="Still to invoice" value={usd(sum(planned))} detail="Planned parts of accepted work" />
        <Stat label="Paid this month" value={usd(sum(paidMonth))} detail={`${paidMonth.length} payment${paidMonth.length === 1 ? "" : "s"}`} />
      </section>
      <section className="mb-6 rounded-lg bg-paper p-5 md:p-7">
        <h2 className="mb-2 text-xl font-bold">Open</h2>
        <PaymentRows payments={open} today={today} showLead />
      </section>
      <section className="rounded-lg bg-paper p-5 md:p-7">
        <h2 className="mb-2 text-xl font-bold">Paid</h2>
        <PaymentRows payments={paid} today={today} showLead />
      </section>
    </>
  );
}
