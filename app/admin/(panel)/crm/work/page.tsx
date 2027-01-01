import { CalendarClock, CircleAlert, HandCoins, Hammer } from "lucide-react";
import { PageTitle } from "@/components/admin/panel";
import { CrmSetup } from "@/components/admin/crm/bits";
import { WorkTable } from "@/components/admin/crm/work-ui";
import { StatCard, StatGrid } from "@/components/blocks/page";
import { requireAdmin } from "@/lib/auth";
import { crmConnected } from "@/lib/crm/db";
import { money } from "@/lib/crm/money";
import { listWork } from "@/lib/crm/people";
import { todayHere } from "@/lib/crm/schema";
import { addDays } from "@/lib/reports/range";

export const metadata = { title: "Work in progress" };

export default async function WorkPage({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  await requireAdmin();
  if (!crmConnected()) return <CrmSetup />;
  const [work, { show }] = await Promise.all([listWork(), searchParams]);
  const today = todayHere();
  const open = work.filter((w) => w.status !== "delivered");
  const late = open.filter((w) => w.due_on && w.due_on < today);
  const week = open.filter((w) => w.due_on && w.due_on >= today && w.due_on <= addDays(today, 7));
  const delivered = work.filter((w) => w.status === "delivered" && (w.delivered_on ?? "") >= `${today.slice(0, 7)}-01`);

  return (
    <>
      <PageTitle title="Work in progress">Every job you gave to a developer or helper, across all your sales. Mark a job delivered here or on its sale; their pay is owed from then.</PageTitle>
      <StatGrid className="mb-6">
        <StatCard icon={Hammer} label="Not delivered" value={String(open.length)} detail={`${money(open.reduce((s, w) => s + w.amount, 0))} of pay waiting on them`} />
        <StatCard icon={CircleAlert} label="Overdue" value={String(late.length)} detail={late.length ? "Past their due date" : "Nothing late"} />
        <StatCard icon={CalendarClock} label="Due this week" value={String(week.length)} detail="In the next seven days" />
        <StatCard
          icon={HandCoins}
          label="Delivered this month"
          value={String(delivered.length)}
          detail={`${money(delivered.reduce((s, w) => s + w.amount, 0))} of pay owed for them`}
          href="/admin/crm/payouts"
        />
      </StatGrid>
      <WorkTable work={work} initial={show === "late" || show === "delivered" || show === "all" ? show : "open"} />
    </>
  );
}
