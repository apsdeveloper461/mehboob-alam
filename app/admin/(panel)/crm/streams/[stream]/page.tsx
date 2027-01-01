import Link from "next/link";
import { notFound } from "next/navigation";
import { CircleDollarSign, Receipt, Trophy, UsersRound } from "lucide-react";
import { PageTitle } from "@/components/admin/panel";
import { CrmSetup, LeadRow } from "@/components/admin/crm/bits";
import { OutreachButtons } from "@/components/admin/crm/outreach";
import { ReportBar } from "@/components/admin/reports/report-bar";
import { trendFor } from "@/components/admin/reports/report-bits";
import { BarList } from "@/components/blocks/charts";
import { Section, StatCard, StatGrid } from "@/components/blocks/page";
import { Button } from "@/components/ui/button";
import { requireAdmin } from "@/lib/auth";
import { crmConnected, outreachToday } from "@/lib/crm/db";
import { money } from "@/lib/crm/money";
import { STREAMS, todayHere, type Stream } from "@/lib/crm/schema";
import { streamReport } from "@/lib/reports/data";
import { share } from "@/lib/reports/funnel";
import { parseRange } from "@/lib/reports/range";

type Props = { params: Promise<{ stream: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

const find = (key: string) => STREAMS.find(([k]) => k === key);

const INTRO: Record<Stream, string> = {
  website: "People who found you: the contact form, Cal.com bookings and forms left unfinished. They arrive by themselves.",
  outreach: "People you found and contacted yourself: cold email, LinkedIn and the rest. Add them one at a time, from a list, or with the Add to CRM button.",
  partner: "Clients a partner brought you, and orders from Fiverr or Upwork. Set who brought a lead on the lead itself.",
};

export async function generateMetadata({ params }: Props) {
  const stream = find((await params).stream);
  return { title: stream ? `${stream[1]} leads` : "Lead stream" };
}

export default async function StreamPage({ params, searchParams }: Props) {
  await requireAdmin();
  const stream = find((await params).stream);
  if (!stream) notFound();
  if (!crmConnected()) return <CrmSetup />;
  const [key, label] = stream;
  const range = parseRange(await searchParams, todayHere());
  const [{ now, before, openCount, openValue, open, bySource, byPartner }, sentToday] = await Promise.all([streamReport(range, key), key === "outreach" ? outreachToday() : Promise.resolve({})]);

  return (
    <>
      <PageTitle
        title={label}
        actions={
          <>
            {key === "outreach" && (
              <>
                <Button asChild variant="outline">
                  <Link href="/admin/crm/import">Add leads faster</Link>
                </Button>
                <Button asChild variant="outline">
                  <Link href="/admin/crm/finder">Lead finder</Link>
                </Button>
              </>
            )}
            {key === "partner" && (
              <>
                <Button asChild variant="outline">
                  <Link href="/admin/crm/people">Team and partners</Link>
                </Button>
                <Button asChild variant="outline">
                  <Link href="/admin/crm/orders">Log a Fiverr or Upwork order</Link>
                </Button>
              </>
            )}
            {key === "website" && (
              <Button asChild variant="outline">
                <Link href="/admin/analytics">Site traffic</Link>
              </Button>
            )}
            <Button asChild>
              <Link href={`/admin/crm/leads?stream=${key}`}>All {label.toLowerCase()} leads</Link>
            </Button>
          </>
        }
      >
        {INTRO[key]}
      </PageTitle>
      <ReportBar value={range} />

      <StatGrid className="mb-6">
        <StatCard icon={UsersRound} label="Leads added" value={String(now.leads)} detail="In these dates" trend={trendFor(range, now.leads, before.leads)} />
        <StatCard
          icon={Trophy}
          label="Won of those"
          value={String(now.won)}
          detail={now.leads ? `${share(now.won / now.leads)} win rate so far` : "No leads yet"}
          trend={trendFor(range, now.won, before.won)}
        />
        <StatCard
          icon={Receipt}
          label="Sold"
          value={money(now.sold)}
          detail={`${now.sales} sale${now.sales === 1 ? "" : "s"} closed in these dates`}
          trend={trendFor(range, now.sold, before.sold)}
          href="/admin/reports/sources"
        />
        <StatCard
          icon={CircleDollarSign}
          label="Open now"
          value={String(openCount)}
          detail={openValue ? `${money(openValue)} if they all say yes` : "Leads still in play"}
          href={`/admin/crm/leads?stream=${key}`}
        />
      </StatGrid>

      <div className="grid items-start gap-6 xl:grid-cols-[2fr_3fr]">
        <div className="flex min-w-0 flex-col gap-6">
          {key === "partner" ? (
            <Section title="Who brought them" description="Leads added in these dates, by partner or platform.">
              <BarList rows={byPartner} empty="No partner or platform brought a lead in these dates." />
            </Section>
          ) : (
            <Section title="Where they came from" description="Leads added in these dates, by source.">
              <BarList rows={bySource} empty="No leads added in these dates." />
            </Section>
          )}
          {key === "outreach" && (
            <Section title="Messages sent today" description="Count each message as you send it. The Outreach report shows how they did.">
              <OutreachButtons today={sentToday} />
              <p className="mt-4 text-sm text-muted-foreground">A lead finder that searches businesses by type and city comes next.</p>
            </Section>
          )}
        </div>
        <Section
          title="Open leads"
          description="Still in play, with the next step due first."
          action={
            openCount > open.length ? (
              <Button asChild size="sm" variant="outline">
                <Link href={`/admin/crm/leads?stream=${key}`}>See all {openCount}</Link>
              </Button>
            ) : undefined
          }
        >
          {open.length === 0 ? (
            <p className="text-muted-foreground">No open leads in this stream.</p>
          ) : (
            <ul>
              {open.map((lead) => (
                <LeadRow key={lead.id} lead={lead} />
              ))}
            </ul>
          )}
        </Section>
      </div>
    </>
  );
}
