import Link from "next/link";
import { MailCheck, Mails, MessageCircleReply, Send } from "lucide-react";
import { PageTitle } from "@/components/admin/panel";
import { CrmSetup } from "@/components/admin/crm/bits";
import { ReportBar } from "@/components/admin/reports/report-bar";
import { csvName, ReportTabs, trendFor } from "@/components/admin/reports/report-bits";
import { ReportChart, ReportTable } from "@/components/admin/reports/report-table";
import { StatCard, StatGrid } from "@/components/blocks/page";
import { requireAdmin } from "@/lib/auth";
import { count } from "@/lib/format";
import { crmConnected } from "@/lib/crm/db";
import { CHANNELS, todayHere } from "@/lib/crm/schema";
import { finderReport, outreachReport } from "@/lib/reports/data";
import { share } from "@/lib/reports/funnel";
import { parseRange } from "@/lib/reports/range";

export const metadata = { title: "Outreach report" };

export default async function OutreachReport({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireAdmin();
  if (!crmConnected()) return <CrmSetup />;
  const range = parseRange(await searchParams, todayHere());
  const [{ now, before, chart, channels, sequenceRows, templateRows }, finder] = await Promise.all([outreachReport(range), finderReport(range)]);
  const used = CHANNELS.filter(([key]) => chart.some((row) => Number(row[key]) > 0));

  return (
    <>
      <PageTitle title="Outreach">
        The messages you sent and who answered. Messages are what you counted with the +1 buttons plus every email the CRM sent; replies are people who wrote back to an email.
      </PageTitle>
      <ReportTabs current="outreach" />
      <ReportBar value={range} />

      <StatGrid className="mb-6">
        <StatCard icon={Send} label="Messages sent" value={count(now.messages)} detail="On every channel" trend={trendFor(range, now.messages, before.messages)} />
        <StatCard
          icon={Mails}
          label="Emails sent"
          value={count(now.emails)}
          detail={`To ${count(now.emailed)} ${now.emailed === 1 ? "person" : "people"}`}
          trend={trendFor(range, now.emails, before.emails)}
        />
        <StatCard icon={MessageCircleReply} label="People who replied" value={count(now.replied)} detail="Of the people you emailed" trend={trendFor(range, now.replied, before.replied)} />
        <StatCard icon={MailCheck} label="Reply rate" value={share(now.replyRate)} detail="People who replied, of people emailed" />
      </StatGrid>

      <div className="mb-6 grid items-start gap-6 xl:grid-cols-[3fr_2fr]">
        <ReportChart
          type="bar"
          stacked
          title={range.step === "day" ? "Messages each day" : "Messages each month"}
          description="By channel."
          data={chart}
          xKey="label"
          format="count"
          height={260}
          series={(used.length ? used : CHANNELS.slice(0, 1)).map(([key, label], i) => ({ key, label, color: ((i % 5) + 1) as 1 | 2 | 3 | 4 | 5 }))}
        />
        <ReportTable
          title="By channel"
          filename={csvName("outreach-by-channel", range)}
          columns={[
            { key: "channel", label: "Channel" },
            { key: "sent", label: "Sent", kind: "count" },
          ]}
          rows={channels}
          total={channels.length > 1 ? { channel: "Total", sent: now.messages } : undefined}
          empty="No messages counted in these dates."
        />
      </div>

      <div className="mb-6 grid items-start gap-6 xl:grid-cols-2">
        <ReportTable
          title="By sequence"
          description="People who started a sequence in these dates, and how it ended for them."
          filename={csvName("outreach-by-sequence", range)}
          columns={[
            { key: "sequence", label: "Sequence" },
            { key: "started", label: "Started", kind: "count" },
            { key: "replied", label: "Replied", kind: "count" },
            { key: "booked", label: "Booked a call", kind: "count" },
            { key: "running", label: "Still running", kind: "count" },
            { key: "replyRate", label: "Reply rate", kind: "percent" },
          ]}
          rows={sequenceRows}
          empty={
            <>
              No one started a sequence in these dates.{" "}
              <Link href="/admin/crm/sequences" className="underline underline-offset-4">
                Open sequences
              </Link>
              .
            </>
          }
        />
        <ReportTable
          title="By template"
          description="Sequence emails sent in these dates. A reply counts for the last template that person was sent."
          filename={csvName("outreach-by-template", range)}
          columns={[
            { key: "template", label: "Template" },
            { key: "sent", label: "Sent", kind: "count" },
            { key: "replied", label: "Replied", kind: "count" },
            { key: "replyRate", label: "Reply rate", kind: "percent" },
          ]}
          rows={templateRows}
          empty="No sequence emails sent in these dates. Emails sent from now on are counted by template."
        />
      </div>
      <ReportTable
        title="Lead finder"
        description={`${count(finder.added)} ${finder.added === 1 ? "business was" : "businesses were"} added as leads in these dates, and ${count(finder.replied)} of them replied or went further. A search is one page of up to 20 businesses.`}
        filename={csvName("outreach-lead-finder", range)}
        columns={[
          { key: "search", label: "Search" },
          { key: "searches", label: "Searches", kind: "count" },
          { key: "found", label: "Found", kind: "count" },
          { key: "withSite", label: "With a website", kind: "count" },
        ]}
        rows={finder.rows}
        total={finder.rows.length > 1 ? finder.total : undefined}
        empty={
          <>
            No lead finder searches in these dates.{" "}
            <Link href="/admin/crm/finder" className="underline underline-offset-4">
              Open the lead finder
            </Link>
            .
          </>
        }
      />
    </>
  );
}
