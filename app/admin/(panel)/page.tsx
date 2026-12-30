import Link from "next/link";
import { Suspense } from "react";
import { BellRing, CalendarCheck, ChartColumn, ChevronRight, Download, FolderPlus, UserPlus, UsersRound, Wallet } from "lucide-react";
import { AreaChartCard, BarChartCard } from "@/components/blocks/charts";
import { PageHeader, Section, StatCard, StatGrid } from "@/components/blocks/page";
import { ChartSkeleton, StatGridSkeleton } from "@/components/blocks/skeletons";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Item, ItemActions, ItemContent, ItemGroup, ItemTitle } from "@/components/ui/item";
import { Progress } from "@/components/ui/progress";
import { count } from "@/lib/format";
import { DraftList } from "@/components/admin/draft-list";
import { analyticsConnected, readVisitTrend } from "@/lib/analytics";
import { parseQuery } from "@/lib/analytics-query";
import { requireAdmin } from "@/lib/auth";
import { crmConnected, dueLeads, listLeads, monthNumbers, upcomingCalls } from "@/lib/crm/db";
import { STAGES, TARGETS, usd } from "@/lib/crm/schema";
import { readContentFresh } from "@/lib/content";
import { countUnread } from "@/lib/messages";
import { tileFor } from "@/lib/projects";
import { formatStamp } from "@/lib/site";

export const metadata = { title: "Overview" };

export default async function Overview() {
  await requireAdmin();
  const [content, unread] = await Promise.all([readContentFresh(), countUnread()]);
  const { projects, profile, experience } = content;
  const live = projects.filter((p) => p.published);
  const drafts = projects.filter((p) => !p.published);
  const plain = live.filter((p) => p.kind !== "practice" && !p.cover);
  const silent = live.flatMap((p) => p.gallery.filter((g) => !g.alt).map(() => p));
  const featured = live.filter((p) => p.featured).length;

  const todo = [
    unread > 0 && { href: "/admin/messages", text: unread === 1 ? "1 unread message" : `${unread} unread messages` },
    !profile.cv && { href: "/admin/profile", text: "Upload your CV to add a download button" },
    plain.length > 0 && { href: "/admin/projects?show=no-cover", text: `${plain.length} projects could use a cover picture` },
    silent.length > 0 && { href: `/admin/projects/${silent[0].slug}`, text: `${silent[0].title} has a screenshot without a description` },
    featured < 4 && { href: "/admin/projects", text: "Mark at least four projects as selected work" },
    !experience.some((e) => e.type === "work" && !e.end) && { href: "/admin/experience", text: "No current job is listed" },
  ].filter((t) => t !== false);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={`Hello, ${profile.name.split(" ")[0]}`}
        description={
          <>
            {live.length} projects are live and {drafts.length} {drafts.length === 1 ? "is a draft" : "are drafts"}.{" "}
            {content.version === 0 ? "Nothing has been changed since the site was built." : `Last change on ${formatStamp(content.updatedAt)}.`}
          </>
        }
        actions={
          <>
            {crmConnected() && (
              <Button asChild variant="outline">
                <Link href="/admin/crm/leads/new">
                  <UserPlus data-icon="inline-start" />
                  Add a lead
                </Link>
              </Button>
            )}
            <Button asChild>
              <Link href="/admin/projects/new">
                <FolderPlus data-icon="inline-start" />
                Add a project
              </Link>
            </Button>
          </>
        }
      />
      {crmConnected() && (
        <Suspense fallback={<StatGridSkeleton />}>
          <SalesSummary />
        </Suspense>
      )}
      <div className="grid gap-6 lg:grid-cols-2">
        {analyticsConnected() && (
          <Suspense fallback={<ChartSkeleton />}>
            <Visits />
          </Suspense>
        )}
        {crmConnected() && (
          <Suspense fallback={<ChartSkeleton />}>
            <Pipeline />
          </Suspense>
        )}
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Section title={todo.length ? "Worth doing next" : "Everything is up to date"} description={todo.length ? undefined : "Nothing on the site needs your attention."}>
          {todo.length > 0 && (
            <ItemGroup className="-mx-2">
              {todo.map((t) => (
                <Item key={t.text} asChild size="sm">
                  <Link href={t.href}>
                    <ItemContent>
                      <ItemTitle>{t.text}</ItemTitle>
                    </ItemContent>
                    <ItemActions>
                      <ChevronRight aria-hidden="true" className="size-4 text-muted-foreground" />
                    </ItemActions>
                  </Link>
                </Item>
              ))}
            </ItemGroup>
          )}
        </Section>
        <Section
          title="Backup"
          description="A file with all the text and settings. Uploaded pictures aren't inside it."
          action={
            <Button asChild variant="outline">
              <a href="/admin/export">
                <Download data-icon="inline-start" />
                Download
              </a>
            </Button>
          }
        >
          <p className="text-sm text-muted-foreground">Keep one before big changes. History can also undo a single save.</p>
        </Section>
      </div>
      {drafts.length > 0 && (
        <Section title="Drafts" description="Only you can see these. Publish puts a project on the live site straight away.">
          <DraftList drafts={drafts.map((p) => ({ slug: p.slug, title: p.title, tagline: p.tagline, picture: p.cover || tileFor(p) }))} />
        </Section>
      )}
    </div>
  );
}

/** This month's sales at a glance, each number opening the page behind it. */
async function SalesSummary() {
  const [month, due, calls, leads] = await Promise.all([monthNumbers(), dueLeads(), upcomingCalls(), listLeads({}, 1000)]);
  const open = leads.filter((l) => l.stage !== "won" && l.stage !== "lost");
  const openValue = open.reduce((sum, l) => sum + l.value_usd, 0);
  return (
    <section aria-label="Sales this month">
      <StatGrid>
        <StatCard icon={BellRing} label="Follow-ups due" value={count(due.length)} detail={due.length ? "Today or earlier" : "You're up to date"} href="/admin/crm" />
        <StatCard
          icon={UsersRound}
          label="New leads this month"
          value={count(month.leads)}
          detail={
            <div className="flex w-full flex-col gap-2">
              <span>of {TARGETS.leads} this month</span>
              <Progress value={Math.min(100, (month.leads / TARGETS.leads) * 100)} aria-label={`${month.leads} of ${TARGETS.leads} leads`} />
            </div>
          }
          href="/admin/crm/leads"
        />
        <StatCard icon={CalendarCheck} label="Calls this week" value={count(calls.length)} detail={`${month.calls} of ${TARGETS.calls} booked this month`} href="/admin/crm" />
        <StatCard icon={Wallet} label="Open deals" value={usd(openValue)} detail={`${open.length} ${open.length === 1 ? "lead" : "leads"} in the pipeline`} href="/admin/crm/pipeline" />
      </StatGrid>
    </section>
  );
}

/** How many leads sit at each open stage, from the pipeline. */
async function Pipeline() {
  const leads = await listLeads({}, 1000);
  const data = STAGES.filter(([key]) => key !== "lost").map(([key, label]) => ({ stage: label, leads: leads.filter((l) => l.stage === key).length }));
  return (
    <BarChartCard
      title="Pipeline"
      description={`${leads.filter((l) => l.stage !== "won" && l.stage !== "lost").length} open leads by stage`}
      data={data}
      xKey="stage"
      series={[{ key: "leads", label: "Leads", color: 1 }]}
      footer={
        <Link href="/admin/crm/pipeline" className="text-sm font-medium underline-offset-4 hover:underline">
          Open the pipeline
        </Link>
      }
    />
  );
}

/** Visitors for the last two weeks, from Vercel. */
async function Visits() {
  const query = parseQuery({ range: "14d" }, Date.now());
  const result = await readVisitTrend(query);
  if ("problem" in result) {
    return (
      <Alert>
        <ChartColumn aria-hidden="true" />
        <AlertTitle>Visits couldn&rsquo;t be read from Vercel just now</AlertTitle>
        <AlertDescription>
          <Link href="/admin/analytics" className="underline underline-offset-4">
            Open Analytics
          </Link>{" "}
          to try again.
        </AlertDescription>
      </Alert>
    );
  }
  const data = result.steps.map((s) => ({
    day: new Date(s.at).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }),
    visitors: s.visitors,
    views: s.pageviews,
  }));
  return (
    <AreaChartCard
      title="Visitors, last 14 days"
      description={`${count(result.total.visitors)} visitors, ${count(result.total.pageviews)} page views`}
      data={data}
      xKey="day"
      series={[{ key: "visitors", label: "Visitors", color: 1 }]}
      footer={
        <Link href="/admin/analytics" className="text-sm font-medium underline-offset-4 hover:underline">
          See everything in Analytics
        </Link>
      }
    />
  );
}
