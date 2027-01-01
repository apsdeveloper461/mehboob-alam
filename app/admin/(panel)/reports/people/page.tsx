import Link from "next/link";
import { BadgeCheck, HandCoins, Hourglass, Wallet } from "lucide-react";
import { PageTitle } from "@/components/admin/panel";
import { CrmSetup } from "@/components/admin/crm/bits";
import { ReportBar } from "@/components/admin/reports/report-bar";
import { csvName, ReportTabs, trendFor } from "@/components/admin/reports/report-bits";
import { ReportChart, ReportTable } from "@/components/admin/reports/report-table";
import { StatCard, StatGrid } from "@/components/blocks/page";
import { Button } from "@/components/ui/button";
import { requireAdmin } from "@/lib/auth";
import { crmConnected } from "@/lib/crm/db";
import { money } from "@/lib/crm/money";
import { todayHere } from "@/lib/crm/schema";
import { peopleReport } from "@/lib/reports/data";
import { parseRange } from "@/lib/reports/range";

export const metadata = { title: "People report" };

export default async function PeopleReport({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireAdmin();
  if (!crmConnected()) return <CrmSetup />;
  const range = parseRange(await searchParams, todayHere());
  const { now, before, owedNow, earnerRows, platformRows } = await peopleReport(range);
  const top = earnerRows.filter((r) => r.earned || r.paid).slice(0, 10);

  return (
    <>
      <PageTitle
        title="People"
        actions={
          <Button asChild variant="outline">
            <Link href="/admin/crm/payouts">Payouts</Link>
          </Button>
        }
      >
        What your partners, salespeople, developers and helpers did in these dates, and what they earned and were paid. Earned counts the sales closed in these dates.
      </PageTitle>
      <ReportTabs current="people" />
      <ReportBar value={range} />

      <StatGrid className="mb-6">
        <StatCard icon={HandCoins} label="Earned by your team" value={money(now.earned)} detail="From sales closed in these dates" trend={trendFor(range, now.earned, before.earned, "down")} />
        <StatCard icon={Wallet} label="Paid out" value={money(now.paid)} detail="Payouts recorded in these dates" trend={trendFor(range, now.paid, before.paid)} href="/admin/crm/payouts" />
        <StatCard icon={Hourglass} label="To pay now" value={money(owedNow)} detail="Owed today, whatever the dates" href="/admin/crm/payouts" />
        <StatCard
          icon={BadgeCheck}
          label="Jobs delivered"
          value={String(now.delivered)}
          detail="By developers and helpers"
          trend={trendFor(range, now.delivered, before.delivered)}
          href="/admin/crm/work?show=delivered"
        />
      </StatGrid>

      {top.length > 0 && (
        <ReportChart
          type="bar"
          horizontal
          title="Earned and paid"
          description="For each person, in these dates."
          className="mb-6 h-auto"
          data={top.map((r) => ({ name: r.name, earned: r.earned, paid: r.paid }))}
          xKey="name"
          format="money"
          height={Math.max(180, top.length * 52)}
          series={[
            { key: "earned", label: "Earned", color: 1 },
            { key: "paid", label: "Paid", color: 3 },
          ]}
        />
      )}

      <div className="flex flex-col gap-6">
        <ReportTable
          title="Your team and partners"
          filename={csvName("people", range)}
          columns={[
            { key: "name", label: "Name" },
            { key: "role", label: "Role" },
            { key: "leads", label: "Leads brought or worked", kind: "count" },
            { key: "brought", label: "Sales brought", kind: "count" },
            { key: "closed", label: "Sales closed", kind: "count" },
            { key: "delivered", label: "Jobs delivered", kind: "count" },
            { key: "earned", label: "Earned", kind: "money" },
            { key: "paid", label: "Paid", kind: "money" },
            { key: "toPay", label: "To pay now", kind: "money" },
          ]}
          rows={earnerRows}
          empty={
            <>
              Nobody on your team did anything in these dates.{" "}
              <Link href="/admin/crm/people" className="underline underline-offset-4">
                Open Team and partners
              </Link>
              .
            </>
          }
        />
        <ReportTable
          title="Platforms"
          description="Sales that came through Fiverr, Upwork and other platforms, and the fees they took."
          filename={csvName("platforms", range)}
          columns={[
            { key: "name", label: "Platform" },
            { key: "sales", label: "Sales", kind: "count" },
            { key: "sold", label: "Sold", kind: "money" },
            { key: "fees", label: "Fees taken", kind: "money" },
          ]}
          rows={platformRows}
          empty="No sales came through a platform in these dates."
        />
      </div>
    </>
  );
}
