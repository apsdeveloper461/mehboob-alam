import { Suspense } from "react";
import { ChartSkeleton, Loading, StatGridSkeleton, TableSkeleton } from "@/components/blocks/skeletons";
import { AnalyticsBoard, type Item } from "@/components/admin/analytics-board";
import { PageTitle, Panel } from "@/components/admin/panel";
import { ReportTabs } from "@/components/admin/reports/report-bits";
import { analyticsConnected, readAnalytics, type Problem, type Row } from "@/lib/analytics";
import { DIMENSION_KEYS, NONE, parseQuery, type Dimension, type Query } from "@/lib/analytics-query";
import { requireAdmin } from "@/lib/auth";
import { getContent } from "@/lib/content";
import { Button } from "@/components/ui/button";
import { toolPages } from "@/lib/tools";

export const metadata = { title: "Site traffic" };

export default async function AnalyticsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireAdmin();
  const connected = analyticsConnected();
  return (
    <>
      <PageTitle title="Site traffic">
        Who visits your site and what they look at, counted by Vercel without cookies. A new visit can take a few minutes to show. A new day starts at 5 am in Pakistan, because Vercel counts in UTC.
      </PageTitle>
      <ReportTabs current="traffic" />
      {connected ? (
        <Suspense
          fallback={
            <Loading label="Getting your numbers from Vercel">
              <StatGridSkeleton />
              <ChartSkeleton height={280} />
              <TableSkeleton rows={6} columns={3} />
            </Loading>
          }
        >
          <Report query={parseQuery(await searchParams, Date.now())} />
        </Suspense>
      ) : (
        <Panel title="Connect this page to Vercel" hint="Visits are already being counted. This page needs a key before it can show them.">
          <ol className="max-w-[70ch] list-decimal space-y-3 pl-6">
            <li>
              Open{" "}
              <a className="link font-semibold" href="https://vercel.com/account/settings/tokens" target="_blank" rel="noreferrer">
                your Vercel tokens
              </a>{" "}
              and make one. Under Scope, choose your team and then only this project.
            </li>
            <li>
              In the project folder on your computer, run <code className="rounded bg-glaze px-1.5 py-0.5 font-semibold">npm run admin:analytics</code> and paste the token when it asks.
            </li>
          </ol>
        </Panel>
      )}
    </>
  );
}

const PROBLEMS: Record<Problem, [title: string, text: string]> = {
  key: ["Vercel refused the key", "It was deleted, has expired, or belongs to another project. Make a new one on Vercel, then run npm run admin:analytics again."],
  off: ["Counting is switched off", "Open this project on vercel.com, go to Analytics and choose Enable."],
  busy: ["Too many requests to Vercel", "Wait a minute, then try again."],
  down: ["Vercel didn't answer", "Your numbers are safe there. Try again in a moment."],
};

async function Report({ query }: { query: Query }) {
  const [result, content] = await Promise.all([readAnalytics(query), getContent()]);
  if ("problem" in result) {
    const [title, text] = PROBLEMS[result.problem];
    return (
      <Panel title={title} hint={text}>
        <Button asChild variant="outline">
          <a href="/admin/analytics">
          Try again
        </a>
        </Button>
      </Panel>
    );
  }
  const pages = new Map([
    ["/", "Home"],
    ["/work", "All work"],
    ...content.projects.map((p) => [`/work/${p.slug}`, p.title] as const),
    ...toolPages(content.projects.filter((p) => p.published)).map((t) => [`/work/with/${t.slug}`, `Work with ${t.name}`] as const),
  ]);
  const label = (key: Dimension, rows: Row[]): Item[] => rows.map((row) => ({ ...row, ...describe(key, row.value, pages) }));
  const { report } = result;
  const each = (lists: Record<Dimension, Row[]>) => Object.fromEntries(DIMENSION_KEYS.map((key) => [key, label(key, lists[key])])) as Record<Dimension, Item[]>;
  // A filter that matches nothing still has to be readable, and removable.
  const options = each(report.options);
  for (const key of DIMENSION_KEYS) {
    const chosen = query.filters[key];
    if (chosen && !options[key].some((o) => o.value === chosen)) options[key].push({ value: chosen, visitors: 0, pageviews: 0, ...describe(key, chosen, pages) });
  }
  return <AnalyticsBoard query={query} total={report.total} before={report.before} steps={report.steps.map((s) => ({ ...s, ...nameStep(s.at, query.step) }))} lists={each(report.lists)} options={options} />;
}

const COUNTRIES = new Intl.DisplayNames(["en"], { type: "region", fallback: "code" });
const DEVICES: Record<string, string> = { mobile: "Phone", tablet: "Tablet", desktop: "Computer", smarttv: "TV" };

function describe(key: Dimension, value: string | null, pages: Map<string, string>): { label: string; detail?: string } {
  if (value === null) return { label: "Everything else" };
  if (value === NONE) return { label: key === "source" ? "Typed in, or not known" : "Not known" };
  if (key === "page") return pages.has(value) ? { label: pages.get(value)!, detail: value } : { label: value };
  if (key === "country") return { label: /^[A-Z]{2}$/.test(value) ? (COUNTRIES.of(value) ?? value) : value };
  if (key === "device") return { label: DEVICES[value.toLowerCase()] ?? value };
  return { label: value };
}

/** Days are UTC, like the counts. Hours are shown in Pakistan time, which is a whole five hours ahead. */
function nameStep(at: number, step: Query["step"]) {
  const d = new Date(step === "hour" ? at + 5 * 3_600_000 : at);
  const day = `${d.getUTCDate()} ${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][d.getUTCMonth()]}`;
  if (step === "day") return { short: day, long: `${["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][d.getUTCDay()]} ${day}` };
  const hour = d.getUTCHours();
  const short = `${hour % 12 || 12} ${hour < 12 ? "am" : "pm"}`;
  return { short, long: `${day}, ${short}` };
}
