import Link from "next/link";
import { Suspense } from "react";
import { ColumnChart, Stat } from "@/components/admin/charts";
import { count } from "@/lib/format";
import { DraftList } from "@/components/admin/draft-list";
import { PageTitle, Panel } from "@/components/admin/panel";
import { analyticsConnected, readVisitTrend } from "@/lib/analytics";
import { parseQuery } from "@/lib/analytics-query";
import { requireAdmin } from "@/lib/auth";
import { crmConnected, dueLeads, listLeads, monthNumbers, upcomingCalls } from "@/lib/crm/db";
import { TARGETS, usd } from "@/lib/crm/schema";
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
    <>
      <PageTitle
        title={`Hello, ${profile.name.split(" ")[0]}`}
        actions={
          <Link href="/admin/projects/new" className="btn btn-solid">
            Add a project
          </Link>
        }
      >
        {live.length} projects are live and {drafts.length} {drafts.length === 1 ? "is a draft" : "are drafts"}.{" "}
        {content.version === 0
          ? "Nothing has been changed since the site was built."
          : `Last change on ${formatStamp(content.updatedAt)}.`}
      </PageTitle>
      {crmConnected() && <SalesSummary />}
      {analyticsConnected() && (
        <Suspense fallback={<p role="status" className="mb-6 rounded-lg bg-paper p-6 text-ink-soft">Getting visits from Vercel</p>}>
          <Visits />
        </Suspense>
      )}
      <Panel title={todo.length ? "Worth doing next" : "Everything is up to date"}>
        {todo.length > 0 && (
          <ul className="divide-y divide-line border-y border-line">
            {todo.map((t) => (
              <li key={t.text}>
                <Link href={t.href} className="block py-3.5 font-medium hover:text-cobalt">
                  {t.text}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Panel>
      {drafts.length > 0 && (
        <Panel title="Drafts" hint="Only you can see these. Publish puts a project on the live site straight away.">
          <DraftList drafts={drafts.map((p) => ({ slug: p.slug, title: p.title, tagline: p.tagline, picture: p.cover || tileFor(p) }))} />
        </Panel>
      )}
      <Panel title="Backup" hint="A file with all the text and settings. Uploaded pictures aren't inside it.">
        <a href="/admin/export" className="btn btn-line">
          Download a backup
        </a>
      </Panel>
    </>
  );
}

/** This month's sales at a glance, each number opening the page behind it. */
async function SalesSummary() {
  const [month, due, calls, leads] = await Promise.all([monthNumbers(), dueLeads(), upcomingCalls(), listLeads({}, 1000)]);
  const open = leads.filter((l) => l.stage !== "won" && l.stage !== "lost");
  const openValue = open.reduce((sum, l) => sum + l.value_usd, 0);
  return (
    <section aria-labelledby="sales" className="mb-6">
      <h2 id="sales" className="mb-4 text-xl font-bold">
        Sales this month
      </h2>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Follow-ups due" value={count(due.length)} detail={due.length ? "Today or earlier" : "You're up to date"} href="/admin/crm" />
        <Stat label="New leads" value={count(month.leads)} detail={`of ${TARGETS.leads} this month`} progress={month.leads / TARGETS.leads} href="/admin/crm/leads" />
        <Stat label="Calls this week" value={count(calls.length)} detail={`${month.calls} of ${TARGETS.calls} booked this month`} href="/admin/crm" />
        <Stat label="Open deals" value={usd(openValue)} detail={`${open.length} ${open.length === 1 ? "lead" : "leads"} in the pipeline`} href="/admin/crm/pipeline" />
      </div>
    </section>
  );
}

/** Visitors for the last two weeks, from Vercel. */
async function Visits() {
  const query = parseQuery({ range: "14d" }, Date.now());
  const result = await readVisitTrend(query);
  if ("problem" in result) {
    return (
      <p className="mb-6 rounded-lg bg-paper p-6">
        Visits couldn&rsquo;t be read from Vercel just now.{" "}
        <Link href="/admin/analytics" className="link font-semibold">
          Open Analytics
        </Link>
      </p>
    );
  }
  const points = result.steps.map((s) => {
    const d = new Date(s.at);
    return {
      key: String(s.at),
      short: d.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }),
      long: d.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }),
      value: s.visitors,
    };
  });
  return (
    <section aria-labelledby="visits" className="mb-6 rounded-lg bg-paper p-5 md:p-7">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
        <h2 id="visits" className="text-xl font-bold">
          Visitors, last 14 days
        </h2>
        <Link href="/admin/analytics" className="link font-semibold">
          See everything in Analytics
        </Link>
      </div>
      <p className="mt-2">
        <span className="text-4xl font-bold">{count(result.total.visitors)}</span> <span className="text-ink-soft">visitors, {count(result.total.pageviews)} page views</span>
      </p>
      <ColumnChart label="Visitors each day for the last 14 days" unit={["visitor", "visitors"]} height="h-36" points={points} />
    </section>
  );
}
