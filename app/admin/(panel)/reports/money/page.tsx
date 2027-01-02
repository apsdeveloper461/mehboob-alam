import Link from "next/link";
import { Coins, HandCoins, PiggyBank, Receipt } from "lucide-react";
import { PageTitle } from "@/components/admin/panel";
import { CrmSetup } from "@/components/admin/crm/bits";
import { ReportBar } from "@/components/admin/reports/report-bar";
import { csvName, ReportTabs, trendFor } from "@/components/admin/reports/report-bits";
import { ReportChart, ReportTable, type ReportRow } from "@/components/admin/reports/report-table";
import { StatCard, StatGrid } from "@/components/blocks/page";
import { Button } from "@/components/ui/button";
import { requireAdmin } from "@/lib/auth";
import { crmConnected } from "@/lib/crm/db";
import { money } from "@/lib/crm/money";
import { formatDay, todayHere } from "@/lib/crm/schema";
import { moneyReport, type MoneyTotals } from "@/lib/reports/data";
import { share } from "@/lib/reports/funnel";
import { parseRange } from "@/lib/reports/range";

export const metadata = { title: "Money report" };

const LEDGER: [key: keyof MoneyTotals, label: string, minus: boolean][] = [
  ["sold", "Sold", false],
  ["fees", "Fees", true],
  ["taxes", "Taxes", true],
  ["saleCosts", "Costs of the projects", true],
  ["work", "Developers and helpers", true],
  ["net", "Net profit", false],
  ["commissions", "Partner and salesperson commission", true],
  ["yours", "Your share", false],
  ["business", "Business costs", true],
  ["kept", "What you keep", false],
];

export default async function MoneyReport({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireAdmin();
  if (!crmConnected()) return <CrmSetup />;
  const range = parseRange(await searchParams, todayHere());
  const { now, before, chart, packages, costRows, saleRows } = await moneyReport(range);

  const ledger: ReportRow[] = LEDGER.map(([key, label, minus]) => {
    const value = now[key] as number;
    const row: ReportRow = { line: label, amount: minus ? -value : value, part: now.sold ? value / now.sold : null };
    if (range.compare) {
      row.before = minus ? -(before[key] as number) : (before[key] as number);
    }
    return row;
  });

  return (
    <>
      <PageTitle
        title="Money"
        actions={
          <>
            <Button asChild variant="outline">
              <Link href="/admin/crm/costs">Business costs</Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/admin/crm/sales">All sales</Link>
            </Button>
          </>
        }
      >
        What your sales brought in and where the money went, for the sales you closed in these dates. Business costs come off at the end, so the last line is what you really keep.
      </PageTitle>
      <ReportTabs current="money" />
      <ReportBar value={range} />

      <StatGrid className="mb-6">
        <StatCard
          icon={Receipt}
          label="Sold"
          value={money(now.sold)}
          detail={`${now.count} sale${now.count === 1 ? "" : "s"} closed`}
          trend={trendFor(range, now.sold, before.sold)}
          href="/admin/crm/sales"
        />
        <StatCard
          icon={Coins}
          label="Received"
          value={money(now.received)}
          detail="Payments marked paid in these dates"
          trend={trendFor(range, now.received, before.received)}
          href="/admin/crm/invoices"
        />
        <StatCard icon={HandCoins} label="Net profit" value={money(now.net)} detail="After fees, taxes, costs and your team's work" trend={trendFor(range, now.net, before.net)} />
        <StatCard
          icon={PiggyBank}
          label="What you keep"
          value={money(now.kept)}
          detail={now.sold ? `${share(now.kept / now.sold)} of what you sold, after commission and business costs` : "After commission and business costs"}
          trend={trendFor(range, now.kept, before.kept)}
        />
      </StatGrid>

      <div className="mb-6 grid items-start gap-6 xl:grid-cols-[3fr_2fr]">
        <ReportChart
          type="bar"
          title={range.step === "day" ? "Each day" : "Each month"}
          description="Sold, net profit and what you keep, by the day each sale was closed."
          data={chart}
          xKey="label"
          format="money"
          height={260}
          series={[
            { key: "sold", label: "Sold", color: 1 },
            { key: "net", label: "Net profit", color: 2 },
            { key: "kept", label: "What you keep", color: 3 },
          ]}
        />
        <ReportTable
          title="Where the money went"
          description={range.compare ? `Beside ${range.beforeLabel}.` : "From the sale price down to what you keep."}
          filename={csvName("where-the-money-went", range)}
          columns={[
            { key: "line", label: "Line" },
            { key: "amount", label: range.compare ? "These dates" : "Amount", kind: "money" },
            ...(range.compare ? [{ key: "before", label: "Before", kind: "money" as const }] : []),
            { key: "part", label: "Of sales", kind: "percent" },
          ]}
          rows={ledger}
          empty="No sales closed in these dates."
        />
      </div>

      <div className="mb-6 grid items-start gap-6 xl:grid-cols-2">
        <ReportTable
          title="By package"
          description="Which package earns you the most."
          filename={csvName("money-by-package", range)}
          columns={[
            { key: "package", label: "Package" },
            { key: "sales", label: "Sales", kind: "count" },
            { key: "sold", label: "Sold", kind: "money" },
            { key: "net", label: "Net profit", kind: "money" },
            { key: "yours", label: "Your share", kind: "money" },
            { key: "margin", label: "Margin", kind: "percent" },
          ]}
          rows={packages}
          empty="No sales closed in these dates."
        />
        <ReportTable
          title="Business costs"
          description="By kind, as they were paid in these dates."
          filename={csvName("business-costs", range)}
          columns={[
            { key: "kind", label: "Kind" },
            { key: "amount", label: "Paid", kind: "money" },
          ]}
          rows={costRows}
          total={costRows.length > 1 ? { kind: "Total", amount: now.business } : undefined}
          empty={
            <>
              No business costs in these dates.{" "}
              <Link href="/admin/crm/costs" className="underline underline-offset-4">
                Add your tools and subscriptions
              </Link>
              .
            </>
          }
        />
      </div>

      <ReportTable
        title="Sales"
        description="Every sale closed in these dates. Open one to see or change its money."
        filename={csvName("sales", range)}
        columns={[
          { key: "sale", label: "Sale" },
          { key: "client", label: "Client" },
          { key: "closed_on", label: "Closed" },
          { key: "sold", label: "Sold", kind: "money" },
          { key: "net", label: "Net profit", kind: "money" },
          { key: "yours", label: "Your share", kind: "money" },
          { key: "margin", label: "Margin", kind: "percent" },
        ]}
        rows={saleRows.map((r) => ({ ...r, closed_on: formatDay(r.closed_on) }))}
        total={saleRows.length > 1 ? { sale: "Total", client: "", closed_on: "", sold: now.sold, net: now.net, yours: now.yours, margin: now.margin } : undefined}
        empty="No sales closed in these dates."
      />
    </>
  );
}
