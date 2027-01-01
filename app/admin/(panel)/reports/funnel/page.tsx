import { CalendarCheck, Clock, Trophy, UsersRound } from "lucide-react";
import { PageTitle } from "@/components/admin/panel";
import { CrmSetup } from "@/components/admin/crm/bits";
import { ReportBar } from "@/components/admin/reports/report-bar";
import { csvName, ReportTabs, trendFor } from "@/components/admin/reports/report-bits";
import { ReportChart, ReportTable } from "@/components/admin/reports/report-table";
import { StatCard, StatGrid } from "@/components/blocks/page";
import { requireAdmin } from "@/lib/auth";
import { crmConnected } from "@/lib/crm/db";
import { stageLabel, STREAMS, todayHere } from "@/lib/crm/schema";
import { funnelReport } from "@/lib/reports/data";
import { share } from "@/lib/reports/funnel";
import { parseRange } from "@/lib/reports/range";

export const metadata = { title: "Funnel report" };

export default async function FunnelReport({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireAdmin();
  if (!crmConnected()) return <CrmSetup />;
  const params = await searchParams;
  const range = parseRange(params, todayHere());
  const stream = STREAMS.some(([key]) => key === params.stream) ? (params.stream as string) : "";
  const person = typeof params.person === "string" && /^(me|\d{1,12})$/.test(params.person) ? params.person : "";
  const { now, before, streams, sellers, lostReasons, salespeople } = await funnelReport(range, { stream, person });

  const chart = now.steps.map((s, i) => ({ stage: stageLabel(s.stage), leads: s.reached, ...(range.compare ? { before: before.steps[i].reached } : {}) }));
  const steps = now.steps.map((s, i) => ({
    stage: stageLabel(s.stage),
    reached: s.reached,
    fromPrevious: s.fromPrevious,
    fromStart: s.fromStart,
    ...(range.compare ? { before: before.steps[i].reached } : {}),
  }));
  const calls = now.steps[3];

  return (
    <>
      <PageTitle title="Funnel">
        How far the leads you added in these dates got, from new to won. A lead that was lost after a call still counts as reaching the call, so you see where people drop out.
      </PageTitle>
      <ReportTabs current="funnel" />
      <ReportBar
        value={range}
        filters={[
          { key: "stream", label: "Stream", value: stream, options: [{ value: "", label: "Every stream" }, ...STREAMS.map(([value, label]) => ({ value, label }))] },
          {
            key: "person",
            label: "Worked by",
            value: person,
            options: [{ value: "", label: "Anyone" }, { value: "me", label: "You" }, ...salespeople.map((p) => ({ value: String(p.id), label: p.name }))],
          },
        ]}
      />

      <StatGrid className="mb-6">
        <StatCard icon={UsersRound} label="Leads added" value={String(now.total)} detail={`${now.open} still open, ${now.lost} lost`} trend={trendFor(range, now.total, before.total)} />
        <StatCard
          icon={CalendarCheck}
          label="Reached a call"
          value={String(calls.reached)}
          detail={calls.fromStart == null ? "No leads yet" : `${share(calls.fromStart)} of the leads`}
          trend={trendFor(range, calls.reached, before.steps[3].reached)}
        />
        <StatCard icon={Trophy} label="Won" value={String(now.won)} detail={now.winRate == null ? "No leads yet" : `${share(now.winRate)} of the leads`} trend={trendFor(range, now.won, before.won)} />
        <StatCard
          icon={Clock}
          label="Days to win"
          value={now.avgDaysToWin == null ? "–" : String(now.avgDaysToWin)}
          detail="On average, from added to won"
          trend={now.avgDaysToWin != null && before.avgDaysToWin != null ? trendFor(range, now.avgDaysToWin, before.avgDaysToWin, "down") : undefined}
        />
      </StatGrid>

      <div className="mb-6 grid items-start gap-6 xl:grid-cols-2">
        <ReportChart
          type="bar"
          horizontal
          title="How far they got"
          description={range.compare ? `These dates beside ${range.beforeLabel}.` : "Leads that reached each step."}
          data={chart}
          xKey="stage"
          format="count"
          height={280}
          series={
            range.compare
              ? [
                  { key: "leads", label: "These dates", color: 1 },
                  { key: "before", label: "Before", color: 4 },
                ]
              : [{ key: "leads", label: "Leads", color: 1 }]
          }
        />
        <ReportTable
          title="Step by step"
          description="Of the leads at the step before, how many moved on."
          filename={csvName("funnel-steps", range)}
          columns={[
            { key: "stage", label: "Step" },
            { key: "reached", label: "Reached", kind: "count" },
            { key: "fromPrevious", label: "From the step before", kind: "percent" },
            { key: "fromStart", label: "Of all leads", kind: "percent" },
            ...(range.compare ? [{ key: "before", label: "Before", kind: "count" as const }] : []),
          ]}
          rows={steps}
          empty="No leads were added in these dates."
        />
      </div>

      <div className="mb-6 grid items-start gap-6 xl:grid-cols-2">
        <ReportTable
          title="By stream"
          description="Where the leads came from, and how they did."
          filename={csvName("funnel-by-stream", range)}
          columns={[
            { key: "label", label: "Stream" },
            { key: "leads", label: "Leads", kind: "count" },
            { key: "calls", label: "Calls", kind: "count" },
            { key: "won", label: "Won", kind: "count" },
            { key: "winRate", label: "Win rate", kind: "percent" },
            { key: "days", label: "Days to win", kind: "days" },
          ]}
          rows={streams}
        />
        <ReportTable
          title="By who worked them"
          description="You, and each salesperson, for the leads given to them."
          filename={csvName("funnel-by-salesperson", range)}
          columns={[
            { key: "label", label: "Worked by" },
            { key: "leads", label: "Leads", kind: "count" },
            { key: "calls", label: "Calls", kind: "count" },
            { key: "won", label: "Won", kind: "count" },
            { key: "winRate", label: "Win rate", kind: "percent" },
            { key: "days", label: "Days to win", kind: "days" },
          ]}
          rows={sellers}
        />
      </div>

      <ReportTable
        title="Why leads were lost"
        description="The reason written on each lost lead. Writing one every time makes this useful."
        filename={csvName("lost-reasons", range)}
        columns={[
          { key: "reason", label: "Reason" },
          { key: "count", label: "Leads", kind: "count" },
        ]}
        rows={lostReasons}
        empty="No leads added in these dates were lost."
      />
    </>
  );
}
