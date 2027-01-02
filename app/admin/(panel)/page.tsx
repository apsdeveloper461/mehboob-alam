import Link from "next/link";
import { Suspense } from "react";
import { BellRing, CalendarCheck, ChartColumn, ChevronRight, Download, FolderPlus, Hammer, HandCoins, PiggyBank, Receipt, TrendingUp, UserPlus, Wallet } from "lucide-react";
import { AreaChartCard, BarChartCard, BarList } from "@/components/blocks/charts";
import { PageHeader, Section, StatCard, StatGrid } from "@/components/blocks/page";
import { ChartSkeleton, SkeletonText, StatGridSkeleton } from "@/components/blocks/skeletons";
import { AttentionList } from "@/components/admin/crm/journey";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Item, ItemActions, ItemContent, ItemGroup, ItemTitle } from "@/components/ui/item";
import { Progress } from "@/components/ui/progress";
import { count } from "@/lib/format";
import { DraftList } from "@/components/admin/draft-list";
import { analyticsConnected, readVisitTrend } from "@/lib/analytics";
import { parseQuery } from "@/lib/analytics-query";
import { requireAdmin } from "@/lib/auth";
import { crmConnected, dueLeads, leadsAdded, listLeads, upcomingCalls } from "@/lib/crm/db";
import { money } from "@/lib/crm/money";
import { needsAttention } from "@/lib/crm/journey-steps";
import { listWork } from "@/lib/crm/people";
import { peopleMoney } from "@/lib/crm/sales";
import { STAGES, STREAMS, TARGETS, todayHere } from "@/lib/crm/schema";
import { monthMoney } from "@/lib/reports/data";
import { addDays, change, parseRange } from "@/lib/reports/range";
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
        <>
          <Suspense fallback={<AttentionSkeleton />}>
            <NeedsAttention />
          </Suspense>
          <Suspense fallback={<StatGridSkeleton />}>
            <MoneyThisMonth />
          </Suspense>
          <Suspense fallback={<StatGridSkeleton />}>
            <WorkToDo />
          </Suspense>
        </>
      )}
      <div className="grid items-start gap-6 lg:grid-cols-2">
        {crmConnected() && (
          <Suspense fallback={<ChartSkeleton />}>
            <LeadsByStream />
          </Suspense>
        )}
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

/** A small heading over a row of numbers, with a link to the page that explains them. */
function RowTitle({ title, href, link }: { title: string; href: string; link: string }) {
  return (
    <div className="mb-3 flex items-baseline justify-between gap-4">
      <h2 className="font-heading text-lg font-semibold">{title}</h2>
      <Link href={href} className="text-sm font-medium underline-offset-4 hover:underline">
        {link}
      </Link>
    </div>
  );
}

/** This month's money, beside the same days last month. Business costs come off what you keep. */
async function MoneyThisMonth() {
  const range = parseRange({ compare: "1" }, todayHere());
  const { now, before, toCollect, owing } = await monthMoney(range);
  return (
    <section aria-label="Money this month">
      <RowTitle title={`Money in ${range.label}`} href="/admin/reports/money" link="Money report" />
      <StatGrid>
        <StatCard icon={Receipt} label="Sold" value={money(now.sold)} detail={`${now.count} sale${now.count === 1 ? "" : "s"} closed`} trend={change(now.sold, before.sold)} href="/admin/crm/sales" />
        <StatCard icon={TrendingUp} label="Net profit" value={money(now.net)} detail="After fees, taxes, costs and your team's work" trend={change(now.net, before.net)} href="/admin/reports/money" />
        <StatCard icon={PiggyBank} label="What you keep" value={money(now.kept)} detail="After commission and business costs" trend={change(now.kept, before.kept)} href="/admin/reports/money" />
        <StatCard icon={Wallet} label="Still to collect" value={money(toCollect)} detail={owing ? `On ${owing} sale${owing === 1 ? "" : "s"}` : "Every sale is paid"} href="/admin/crm/invoices" />
      </StatGrid>
    </section>
  );
}

/** What's going wrong: late invoices, unsigned contracts, late jobs, failed emails and the rest. */
async function NeedsAttention() {
  const items = await needsAttention();
  return (
    <Section
      id="attention"
      title={items.length ? `Needs attention (${items.length})` : "Needs attention"}
      action={
        <Link href="/admin/crm#attention" className="text-sm font-medium underline-offset-4 hover:underline">
          Sales today
        </Link>
      }
    >
      <AttentionList items={items} limit={6} />
    </Section>
  );
}

function AttentionSkeleton() {
  return (
    <Section title="Needs attention">
      <SkeletonText lines={3} />
    </Section>
  );
}

/** What needs doing: follow-ups, calls, your team's jobs and the people waiting to be paid. */
async function WorkToDo() {
  const today = todayHere();
  const [due, calls, work, owed] = await Promise.all([dueLeads(), upcomingCalls(), listWork(), peopleMoney()]);
  const jobs = work.filter((w) => w.status !== "delivered" && w.due_on && w.due_on <= addDays(today, 7));
  const late = jobs.filter((w) => w.due_on! < today).length;
  const toPay = [...owed.values()].filter((m) => m.balance.toPay > 0);
  const total = toPay.reduce((sum, m) => sum + m.balance.toPay, 0);
  return (
    <section aria-label="Work to do">
      <RowTitle title="Work to do" href="/admin/crm" link="Sales today" />
      <StatGrid>
        <StatCard icon={BellRing} label="Follow-ups due" value={count(due.length)} detail={due.length ? "Today or earlier" : "You're up to date"} href="/admin/crm" />
        <StatCard icon={CalendarCheck} label="Calls this week" value={count(calls.length)} detail={calls.length ? "Booked through Cal.com or by hand" : "None booked yet"} href="/admin/crm" />
        <StatCard
          icon={Hammer}
          label="Team jobs due"
          value={count(jobs.length)}
          detail={late ? `${late} overdue` : "In the next seven days"}
          href={late ? "/admin/crm/work?show=late" : "/admin/crm/work"}
        />
        <StatCard
          icon={HandCoins}
          label="To pay people"
          value={money(total)}
          detail={toPay.length ? `${toPay.length} ${toPay.length === 1 ? "person is" : "people are"} owed` : "Nobody is owed"}
          href="/admin/crm/payouts"
        />
      </StatGrid>
    </section>
  );
}

/** Leads added this month from each stream, toward the month's target. */
async function LeadsByStream() {
  const range = parseRange({}, todayHere());
  const leads = await leadsAdded(range);
  const rows = STREAMS.map(([key, label]) => ({ key, label, value: leads.filter((l) => l.stream === key).length, href: `/admin/crm/streams/${key}` }));
  return (
    <Section
      title="Leads this month, by stream"
      description={
        <div className="flex flex-col gap-2">
          <span>
            {leads.length} of {TARGETS.leads} this month
          </span>
          <Progress value={Math.min(100, (leads.length / TARGETS.leads) * 100)} aria-label={`${leads.length} of ${TARGETS.leads} leads`} />
        </div>
      }
      footer={
        <Link href="/admin/reports/sources" className="text-sm font-medium underline-offset-4 hover:underline">
          See the Sources report
        </Link>
      }
    >
      <BarList rows={rows} empty="No leads added this month yet." />
    </Section>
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
            Open Site traffic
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
          See all site traffic
        </Link>
      }
    />
  );
}
