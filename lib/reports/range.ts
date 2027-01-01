/**
 * The dates a report covers, shared by the report pages on the server and the
 * date bar on screen. Days are yyyy-mm-dd on your own clock (Pakistan time), as
 * everywhere in the CRM. Pure: no database, so the worked examples in
 * scripts/test-reports.mts can check it.
 */

export const REPORT_RANGES = [
  ["month", "This month"],
  ["last_month", "Last month"],
  ["3m", "Last 3 months"],
  ["year", "This year"],
  ["custom", "Choose dates"],
] as const;
export type RangeKey = (typeof REPORT_RANGES)[number][0];

export type Span = { from: string; to: string };

export type ReportRange = Span & {
  range: RangeKey;
  label: string;
  /** Whether the period before is shown beside this one. */
  compare: boolean;
  /** The period just before, of the same kind: last month up to the same day, the year before, or as many days. */
  before: Span;
  beforeLabel: string;
  /** Charts count by day for short periods and by month for long ones. */
  step: "day" | "month";
  today: string;
};

/** The earliest day a custom range can start on. */
export const OLDEST_DAY = "2024-01-01";

const DAY = 86_400_000;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const LONG_MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

const ms = (day: string) => Date.parse(`${day}T00:00:00Z`);
const dayOf = (t: number) => new Date(t).toISOString().slice(0, 10);
const parts = (day: string) => day.split("-").map(Number) as [number, number, number];
export const isDay = (value: unknown): value is string => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(ms(value)) && dayOf(ms(value)) === value;

export const addDays = (day: string, n: number) => dayOf(ms(day) + n * DAY);
/** Whole days from a to b: 0 for the same day, 1 for the next. */
export const daysBetween = (a: string, b: string) => Math.round((ms(b) - ms(a)) / DAY);
const lastDayOfMonth = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();

/** The same day n months later (or earlier), kept inside a shorter month: 31 Jan + 1 month is 28 Feb. */
export function addMonths(day: string, n: number) {
  const [y, m, d] = parts(day);
  const first = new Date(Date.UTC(y, m - 1 + n, 1));
  const year = first.getUTCFullYear();
  const month = first.getUTCMonth() + 1;
  return dayOf(Date.UTC(year, month - 1, Math.min(d, lastDayOfMonth(year, month))));
}
const monthStart = (day: string) => `${day.slice(0, 7)}-01`;
const monthEnd = (day: string) => {
  const [y, m] = parts(day);
  return `${day.slice(0, 7)}-${String(lastDayOfMonth(y, m)).padStart(2, "0")}`;
};

export const inSpan = (day: string | null | undefined, span: Span) => Boolean(day) && day! >= span.from && day! <= span.to;

/** "15 Jan 2027", "1–15 Jan 2027", "January 2027", "1 Dec 2026 – 15 Jan 2027". */
export function spanLabel({ from, to }: Span) {
  const [fy, fm, fd] = parts(from);
  const [ty, tm, td] = parts(to);
  if (from === to) return `${fd} ${MONTHS[fm - 1]} ${fy}`;
  if (fy === ty && fm === tm) return fd === 1 && td === lastDayOfMonth(ty, tm) ? `${LONG_MONTHS[fm - 1]} ${fy}` : `${fd}–${td} ${MONTHS[fm - 1]} ${fy}`;
  if (fy === ty) return `${fd} ${MONTHS[fm - 1]} – ${td} ${MONTHS[tm - 1]} ${ty}`;
  return `${fd} ${MONTHS[fm - 1]} ${fy} – ${td} ${MONTHS[tm - 1]} ${ty}`;
}

type Params = Record<string, string | string[] | undefined>;

export function parseRange(params: Params, today: string): ReportRange {
  const one = (key: string) => (typeof params[key] === "string" ? (params[key] as string) : "");
  let range = (REPORT_RANGES.find(([key]) => key === one("range"))?.[0] ?? "month") as RangeKey;
  const clamp = (day: string) => (day < OLDEST_DAY ? OLDEST_DAY : day > today ? today : day);

  let span: Span;
  let before: Span;
  if (range === "custom" && isDay(one("from")) && isDay(one("to"))) {
    const [a, b] = [clamp(one("from")), clamp(one("to"))].sort();
    span = { from: a, to: b };
    const length = daysBetween(a, b) + 1;
    before = { from: addDays(a, -length), to: addDays(a, -1) };
  } else if (range === "last_month") {
    const start = addMonths(monthStart(today), -1);
    span = { from: start, to: monthEnd(start) };
    const earlier = addMonths(start, -1);
    before = { from: earlier, to: monthEnd(earlier) };
  } else if (range === "3m") {
    span = { from: addMonths(monthStart(today), -2), to: today };
    before = { from: addMonths(span.from, -3), to: addMonths(today, -3) };
  } else if (range === "year") {
    const [y] = parts(today);
    span = { from: `${y}-01-01`, to: today };
    before = { from: `${y - 1}-01-01`, to: addMonths(today, -12) };
  } else {
    range = "month";
    span = { from: monthStart(today), to: today };
    before = { from: addMonths(span.from, -1), to: addMonths(today, -1) };
  }
  return {
    range,
    ...span,
    label: spanLabel(span),
    compare: one("compare") === "1",
    before,
    beforeLabel: spanLabel(before),
    step: daysBetween(span.from, span.to) + 1 <= 62 ? "day" : "month",
    today,
  };
}

/** The address of a report for a range, keeping any other filters. */
export function rangeSearch(r: Pick<ReportRange, "range" | "from" | "to" | "compare">, extra: Record<string, string> = {}) {
  const search = new URLSearchParams();
  if (r.range !== "month") search.set("range", r.range);
  if (r.range === "custom") {
    search.set("from", r.from);
    search.set("to", r.to);
  }
  if (r.compare) search.set("compare", "1");
  for (const [key, value] of Object.entries(extra)) if (value) search.set(key, value);
  const text = search.toString();
  return text ? `?${text}` : "";
}

export type Bucket = { key: string; short: string; long: string };

/** Every day, or every month, in a span, so quiet ones show as zero on a chart. */
export function buckets(span: Span, step: ReportRange["step"]): Bucket[] {
  if (step === "day") {
    return Array.from({ length: daysBetween(span.from, span.to) + 1 }, (_, i) => {
      const day = addDays(span.from, i);
      const [y, m, d] = parts(day);
      return { key: day, short: `${d} ${MONTHS[m - 1]}`, long: `${WEEKDAYS[new Date(ms(day)).getUTCDay()]} ${d} ${LONG_MONTHS[m - 1]} ${y}` };
    });
  }
  const list: Bucket[] = [];
  for (let day = monthStart(span.from); day <= span.to; day = addMonths(day, 1)) {
    const [y, m] = parts(day);
    list.push({ key: day.slice(0, 7), short: `${MONTHS[m - 1]}${y === parts(span.to)[0] ? "" : ` ${String(y).slice(2)}`}`, long: `${LONG_MONTHS[m - 1]} ${y}` });
  }
  return list;
}

export const bucketKey = (day: string, step: ReportRange["step"]) => (step === "day" ? day : day.slice(0, 7));

/** How many times a business cost was charged in a span: once, or every month on the day it started, until it ended or today. */
export function costCharges(cost: { repeats: "once" | "monthly"; started_on: string; ended_on: string | null }, span: Span, today: string): string[] {
  const last = [span.to, today, cost.ended_on ?? span.to].sort()[0];
  if (cost.repeats === "once") return cost.started_on >= span.from && cost.started_on <= last ? [cost.started_on] : [];
  const [sy, sm] = parts(cost.started_on);
  const [fy, fm] = parts(span.from);
  // Start at the first month that can land in the span, counted from the start each time so the 31st stays the 31st.
  let k = Math.max(0, (fy - sy) * 12 + (fm - sm) - 1);
  const days: string[] = [];
  for (let day = addMonths(cost.started_on, k); day <= last; day = addMonths(cost.started_on, ++k)) {
    if (day >= span.from) days.push(day);
  }
  return days;
}

/** The change from the period before, ready for a StatCard trend. Empty when there is nothing to compare with. */
export function change(now: number, before: number, goodWhen: "up" | "down" = "up") {
  if (before === 0 && now === 0) return { value: "No change", direction: "flat" as const, goodWhen, label: "vs the period before" };
  if (before === 0) return { value: "New", direction: "up" as const, goodWhen, label: "nothing the period before" };
  const diff = (now - before) / Math.abs(before);
  const rounded = Math.round(diff * 100);
  return {
    value: `${rounded > 0 ? "+" : ""}${rounded}%`,
    direction: rounded > 0 ? ("up" as const) : rounded < 0 ? ("down" as const) : ("flat" as const),
    goodWhen,
    label: "vs the period before",
  };
}
