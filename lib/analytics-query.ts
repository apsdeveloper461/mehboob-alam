/** What the Analytics page can ask for. Shared by the server, which asks Vercel, and the filters on screen. */

/** Vercel's free plan answers for the last 31 days, counting today. Raise it if the plan changes. */
const WINDOW_DAYS = 31;

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

export const RANGES = [
  ["24h", "Last 24 hours"],
  ["7d", "Last 7 days"],
  ["14d", "Last 14 days"],
  ["30d", "Last 30 days"],
  ["custom", "Choose dates"],
] as const;
export type Range = (typeof RANGES)[number][0];

export const DIMENSIONS = {
  page: { field: "requestPath", title: "Pages", label: "Page", all: "All pages" },
  source: { field: "referrerHostname", title: "Where they came from", label: "Came from", all: "Anywhere" },
  country: { field: "country", title: "Countries", label: "Country", all: "All countries" },
  device: { field: "deviceType", title: "Devices", label: "Device", all: "All devices" },
  browser: { field: "browserName", title: "Browsers", label: "Browser", all: "All browsers" },
  system: { field: "osName", title: "Systems", label: "System", all: "All systems" },
} as const;
export type Dimension = keyof typeof DIMENSIONS;
export const DIMENSION_KEYS = Object.keys(DIMENSIONS) as Dimension[];

/** Stands for "Vercel had no value", such as a visit with no referring site. */
export const NONE = "(none)";

export type Filters = Partial<Record<Dimension, string>>;
/** Both ends in milliseconds. `until` is the last millisecond that counts, because Vercel rounds it up. */
export type Span = { since: number; until: number };
export type Query = Span & {
  range: Range;
  step: "hour" | "day";
  /** First and last day, and the oldest one that can be chosen, as yyyy-mm-dd. */
  from: string;
  to: string;
  oldest: string;
  today: string;
  /** The same length of time just before, when Vercel still has it. */
  before: Span | null;
  filters: Filters;
};

type Params = Record<string, string | string[] | undefined>;

const dayOf = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** Days are UTC days, because that's how Vercel counts them. */
export function parseQuery(params: Params, now: number): Query {
  const one = (key: string) => (typeof params[key] === "string" ? params[key] : "");
  const today = Math.floor(now / DAY) * DAY;
  const oldest = today - (WINDOW_DAYS - 1) * DAY;
  const thisHour = Math.floor(now / HOUR) * HOUR;

  const pickDay = (key: string) => {
    const ms = /^\d{4}-\d{2}-\d{2}$/.test(one(key)) ? Date.parse(one(key)) : NaN;
    return Number.isNaN(ms) ? null : Math.min(Math.max(ms, oldest), today);
  };
  const [a, b] = [pickDay("from"), pickDay("to")];

  let range = RANGES.find(([key]) => key === one("range"))?.[0] ?? "7d";
  if (range === "custom" && (a === null || b === null)) range = "7d";

  let since: number;
  let end = thisHour + HOUR;
  let length: number;
  if (range === "24h") {
    length = DAY;
    since = end - DAY;
  } else if (range === "custom") {
    since = Math.min(a!, b!);
    length = Math.max(a!, b!) + DAY - since;
    end = Math.min(end, since + length);
  } else {
    length = Number.parseInt(range) * DAY;
    since = today + DAY - length;
  }
  const until = end - 1;

  const filters: Filters = {};
  for (const key of DIMENSION_KEYS) {
    const value = one(key);
    if (value && value.length <= 300) filters[key] = value;
  }
  return {
    range,
    step: length === DAY ? "hour" : "day",
    since,
    until,
    from: dayOf(since),
    to: dayOf(until),
    oldest: dayOf(oldest),
    today: dayOf(today),
    before: since - length >= oldest ? { since: since - length, until: until - length } : null,
    filters,
  };
}

export function toSearch({ range, from, to, filters }: Pick<Query, "range" | "from" | "to" | "filters">) {
  const search = new URLSearchParams({ range });
  if (range === "custom") {
    search.set("from", from);
    search.set("to", to);
  }
  for (const key of DIMENSION_KEYS) if (filters[key]) search.set(key, filters[key]);
  return `?${search}`;
}

/** The start of every hour or day in a span, so quiet ones show as zero. */
export function stepsIn({ since, until, step }: Query) {
  const size = step === "hour" ? HOUR : DAY;
  return Array.from({ length: Math.ceil((until - since) / size) }, (_, i) => since + i * size);
}
