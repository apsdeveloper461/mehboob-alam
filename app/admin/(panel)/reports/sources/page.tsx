import { HandCoins, Receipt, Trophy, UsersRound } from "lucide-react";
import { PageTitle } from "@/components/admin/panel";
import { CrmSetup } from "@/components/admin/crm/bits";
import { ReportBar } from "@/components/admin/reports/report-bar";
import { csvName, ReportTabs, trendFor } from "@/components/admin/reports/report-bits";
import { ReportChart, ReportDonut, ReportTable, type ReportColumn } from "@/components/admin/reports/report-table";
import { StatCard, StatGrid } from "@/components/blocks/page";
import { requireAdmin } from "@/lib/auth";
import { crmConnected } from "@/lib/crm/db";
import { money } from "@/lib/crm/money";
import { todayHere } from "@/lib/crm/schema";
import { sourcesReport } from "@/lib/reports/data";
import { share } from "@/lib/reports/funnel";
import { parseRange } from "@/lib/reports/range";

export const metadata = { title: "Sources report" };

const columns = (first: string): ReportColumn[] => [
  { key: "label", label: first },
  { key: "leads", label: "Leads added", kind: "count" },
  { key: "won", label: "Won of those", kind: "count" },
  { key: "winRate", label: "Win rate", kind: "percent" },
  { key: "sales", label: "Sales closed", kind: "count" },
  { key: "sold", label: "Sold", kind: "money" },
  { key: "net", label: "Net profit", kind: "money" },
];

export default async function SourcesReport({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireAdmin();
  if (!crmConnected()) return <CrmSetup />;
  const range = parseRange(await searchParams, todayHere());
  const { now, before, streams, sources, partners } = await sourcesReport(range);

  return (
    <>
      <PageTitle title="Sources">
        Where your leads and sales come from. Leads count when they were added in these dates; sales count when they were closed in these dates, under the stream and source of their client.
      </PageTitle>
      <ReportTabs current="sources" />
      <ReportBar value={range} />

      <StatGrid className="mb-6">
        <StatCard icon={UsersRound} label="Leads added" value={String(now.leads)} detail="From every stream" trend={trendFor(range, now.leads, before.leads)} href="/admin/crm/leads" />
        <StatCard
          icon={Trophy}
          label="Won of those"
          value={String(now.won)}
          detail={now.leads ? `${share(now.won / now.leads)} win rate so far` : "No leads yet"}
          trend={trendFor(range, now.won, before.won)}
        />
        <StatCard icon={Receipt} label="Sold" value={money(now.sold)} detail="Sales closed in these dates" trend={trendFor(range, now.sold, before.sold)} />
        <StatCard icon={HandCoins} label="Net profit" value={money(now.net)} detail="From those sales" trend={trendFor(range, now.net, before.net)} />
      </StatGrid>

      <div className="mb-6 grid items-start gap-6 xl:grid-cols-[3fr_2fr]">
        <ReportChart
          type="bar"
          horizontal
          title="Leads and wins by source"
          description="Spend more time on the sources that bring wins."
          data={sources.map((s) => ({ source: s.label, leads: s.leads, won: s.won }))}
          xKey="source"
          format="count"
          height={Math.max(200, sources.length * 44)}
          series={[
            { key: "leads", label: "Leads added", color: 1 },
            { key: "won", label: "Won", color: 3 },
          ]}
        />
        <ReportDonut
          title="Sold by stream"
          description="Sales closed in these dates."
          data={streams.filter((s) => s.sold > 0).map((s) => ({ stream: s.label, sold: s.sold }))}
          nameKey="stream"
          valueKey="sold"
          format="money"
          totalLabel="Sold"
        />
      </div>

      <div className="flex flex-col gap-6">
        <ReportTable
          title="By stream"
          description="Your website, your own outreach, and partners and platforms."
          filename={csvName("sources-by-stream", range)}
          columns={columns("Stream")}
          rows={streams}
        />
        <ReportTable title="By source" filename={csvName("sources-by-source", range)} columns={columns("Source")} rows={sources} />
        <ReportTable
          title="By partner or platform"
          description="Leads and sales each partner or platform brought you."
          filename={csvName("sources-by-partner", range)}
          columns={columns("Partner or platform")}
          rows={partners}
          empty="No partner or platform brought a lead or a sale in these dates."
        />
      </div>
    </>
  );
}
