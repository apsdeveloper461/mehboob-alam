import "server-only";
import { z } from "zod";
import { DIMENSION_KEYS, DIMENSIONS, NONE, stepsIn, type Dimension, type Filters, type Query, type Span } from "./analytics-query";

/** Set with `npm run admin:analytics`. The key only reaches this one project. */
const settings = () => ({
  token: process.env.ANALYTICS_TOKEN ?? "",
  project: process.env.ANALYTICS_PROJECT_ID ?? "",
  team: process.env.ANALYTICS_TEAM_ID ?? "",
});

export const analyticsConnected = () => Boolean(settings().token && settings().project);

export type Counts = { visitors: number; pageviews: number };
/** `value` is null for the row Vercel adds up from everything past the first 100. */
export type Row = Counts & { value: string | null };
export type Report = {
  total: Counts;
  before: Counts | null;
  steps: (Counts & { at: number })[];
  lists: Record<Dimension, Row[]>;
  /** What each filter can be set to while the other filters stay as they are. */
  options: Record<Dimension, Row[]>;
};
export type Problem = "key" | "off" | "busy" | "down";

class AnalyticsError extends Error {
  constructor(readonly problem: Problem) {
    super(`Vercel analytics: ${problem}`);
  }
}

const answerSchema = z.object({
  data: z.array(z.looseObject({ visitors: z.number(), pageviews: z.number() })),
});

/** Quotes inside a value are doubled, so nothing in the address bar can change what is being asked. */
const toFilter = (filters: Filters) =>
  DIMENSION_KEYS.filter((key) => filters[key])
    .map((key) => `${DIMENSIONS[key].field} eq '${filters[key] === NONE ? "" : filters[key]!.replaceAll("'", "''")}'`)
    .join(" and ");

async function ask(by: string, span: Span, filters: Filters) {
  const { token, project, team } = settings();
  const search = new URLSearchParams({
    projectId: project,
    by,
    since: new Date(span.since).toISOString(),
    until: new Date(span.until).toISOString(),
    limit: "100",
  });
  if (team) search.set("teamId", team);
  const filter = toFilter(filters);
  if (filter) search.set("filter", filter);

  let response: Response;
  try {
    response = await fetch(`https://api.vercel.com/v1/query/web-analytics/visits/aggregate?${search}`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
      signal: AbortSignal.timeout(12_000),
    });
  } catch {
    throw new AnalyticsError("down");
  }
  if (!response.ok) {
    const reason = await response.text().catch(() => "");
    console.error(`Vercel analytics answered ${response.status} for ${by}: ${reason.slice(0, 300)}`);
    if (response.status === 401 || response.status === 403) throw new AnalyticsError("key");
    if (response.status === 429) throw new AnalyticsError("busy");
    throw new AnalyticsError(/not enabled/i.test(reason) ? "off" : "down");
  }
  const answer = answerSchema.safeParse(await response.json().catch(() => null));
  if (!answer.success) throw new AnalyticsError("down");
  return answer.data.data;
}

/** Vercel only counts the live site here, so grouping by environment gives one row: the total. */
async function askTotal(span: Span, filters: Filters): Promise<Counts> {
  const rows = await ask("environment", span, filters);
  return {
    visitors: rows.reduce((sum, r) => sum + r.visitors, 0),
    pageviews: rows.reduce((sum, r) => sum + r.pageviews, 0),
  };
}

async function askList(key: Dimension, span: Span, filters: Filters): Promise<Row[]> {
  const { field } = DIMENSIONS[key];
  return (await ask(field, span, filters)).map((r) => ({
    value: r[field] === "Others" ? null : String(r[field] ?? "") || NONE,
    visitors: r.visitors,
    pageviews: r.pageviews,
  }));
}

const byKey = async (load: (key: Dimension) => Promise<Row[]>) => Object.fromEntries(await Promise.all(DIMENSION_KEYS.map(async (key) => [key, await load(key)]))) as Record<Dimension, Row[]>;

export async function readAnalytics(query: Query): Promise<{ report: Report } | { problem: Problem }> {
  const { filters, before } = query;
  const listOf = Object.fromEntries(DIMENSION_KEYS.map((key) => [key, askList(key, query, filters)])) as Record<Dimension, Promise<Row[]>>;
  try {
    const [total, earlier, byStep, lists, options] = await Promise.all([
      askTotal(query, filters),
      before && askTotal(before, filters),
      ask(query.step, query, filters),
      byKey((key) => listOf[key]),
      byKey((key) => (filters[key] ? askList(key, query, { ...filters, [key]: undefined }) : listOf[key])),
    ]);
    const counted = new Map(byStep.map((r) => [Date.parse(String(r.timestamp)), r]));
    return {
      report: {
        total,
        before: earlier,
        steps: stepsIn(query).map((at) => ({ at, visitors: counted.get(at)?.visitors ?? 0, pageviews: counted.get(at)?.pageviews ?? 0 })),
        lists,
        options,
      },
    };
  } catch (error) {
    if (error instanceof AnalyticsError) return { problem: error.problem };
    throw error;
  }
}

/** Only the total and the count per step, for the Overview: two requests instead of the full report's dozen. */
export async function readVisitTrend(query: Query): Promise<{ total: Counts; steps: (Counts & { at: number })[] } | { problem: Problem }> {
  try {
    const [total, byStep] = await Promise.all([askTotal(query, {}), ask(query.step, query, {})]);
    const counted = new Map(byStep.map((r) => [Date.parse(String(r.timestamp)), r]));
    return { total, steps: stepsIn(query).map((at) => ({ at, visitors: counted.get(at)?.visitors ?? 0, pageviews: counted.get(at)?.pageviews ?? 0 })) };
  } catch (error) {
    if (error instanceof AnalyticsError) return { problem: error.problem };
    throw error;
  }
}
