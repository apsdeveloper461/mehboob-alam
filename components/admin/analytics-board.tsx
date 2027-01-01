"use client";

import { useRouter } from "next/navigation";
import { useId, useOptimistic, useState, useTransition } from "react";
import { BarList, ColumnChart, ViewToggle, type ChartView } from "@/components/blocks/charts";
import { DateRangePicker } from "@/components/blocks/date-picker";
import { Section } from "@/components/blocks/page";
import { SelectBox } from "@/components/blocks/select-box";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import type { Counts } from "@/lib/analytics";
import { DIMENSION_KEYS, DIMENSIONS, RANGES, toSearch, type Dimension, type Query, type Range } from "@/lib/analytics-query";

type Metric = keyof Counts;
export type Item = Counts & { value: string | null; label: string; detail?: string };
type Step = Counts & { at: number; short: string; long: string };
type Choice = Pick<Query, "range" | "from" | "to" | "filters">;

const METRICS: [Metric, string][] = [
  ["visitors", "Visitors"],
  ["pageviews", "Page views"],
];
/** The lists on a wide screen, as two columns that come out about the same height. */
const COLUMNS: Dimension[][] = [
  ["page", "country"],
  ["source", "device", "browser", "system"],
];
/** Written out by hand, because servers and browsers can disagree on number formats. */
const count = (n: number) => String(n).replace(/\B(?=(\d{3})+$)/g, ",");

export function AnalyticsBoard({ query, total, before, steps, lists, options }: { query: Query; total: Counts; before: Counts | null; steps: Step[]; lists: Record<Dimension, Item[]>; options: Record<Dimension, Item[]> }) {
  const router = useRouter();
  const [busy, go] = useTransition();
  const [choice, setChoice] = useOptimistic<Choice>(query);
  const [metric, setMetric] = useState<Metric>("visitors");
  const [view, setView] = useState<ChartView>("chart");

  const change = (next: Partial<Choice>) =>
    go(() => {
      const full = { ...choice, ...next };
      setChoice(full);
      router.push(`/admin/analytics${toSearch(full)}`, { scroll: false });
    });
  const setFilter = (key: Dimension, value: string) => change({ filters: { ...choice.filters, [key]: value || undefined } });
  const filtered = DIMENSION_KEYS.some((key) => choice.filters[key]);

  return (
    <>
      <Section className="mb-6">
        <div aria-label="Filters" role="group" className="grid grid-cols-2 gap-x-4 gap-y-4 lg:grid-cols-4 2xl:grid-cols-8">
          <Pick label="Period" value={choice.range} onChange={(value) => change({ range: value as Range })} options={RANGES.map(([value, label]) => ({ value, label }))} className="col-span-2" />
          {DIMENSION_KEYS.map((key) => (
            <Pick
              key={key}
              label={DIMENSIONS[key].label}
              value={choice.filters[key] ?? ""}
              onChange={(value) => setFilter(key, value)}
              options={[{ value: "", label: DIMENSIONS[key].all }, ...options[key].flatMap(({ value, label }) => (value === null ? [] : [{ value, label }]))]}
            />
          ))}
        </div>
        {(choice.range === "custom" || filtered) && (
          <div className="mt-4 flex flex-wrap items-end gap-4">
            {choice.range === "custom" && (
              <Labelled label="Days" className="w-full sm:w-80">
                {(id) => <DateRangePicker id={id} from={choice.from} to={choice.to} min={query.oldest} max={query.today} onValueChange={({ from, to }) => change({ from, to })} />}
              </Labelled>
            )}
            {filtered && (
              <Button type="button" variant="link" className="px-0" onClick={() => change({ filters: {} })}>
                Clear filters
              </Button>
            )}
          </div>
        )}
        <p role="status" className="sr-only">
          {busy ? "Getting the numbers" : `${count(total.visitors)} visitors and ${count(total.pageviews)} page views`}
        </p>
      </Section>

      <div aria-busy={busy} className={`transition-opacity ${busy ? "opacity-50" : ""}`}>
        <Section className="mb-6">
          <div className="flex items-start justify-between gap-4">
          <div role="group" aria-label="Show" className="grid grid-cols-2 gap-x-5 md:flex md:gap-x-10">
            {METRICS.map(([key, label]) => (
              <button key={key} type="button" aria-pressed={metric === key} onClick={() => setMetric(key)} className="border-b-[3px] border-transparent pb-2 text-left text-ink-soft hover:text-ink aria-pressed:border-cobalt aria-pressed:text-ink">
                <span className="block text-base font-semibold">{label}</span>
                <span className="display-sm mt-1 block text-4xl md:text-5xl">{count(total[key])}</span>
                {before && <span className="mt-1.5 block text-base text-ink-soft">{compare(total[key], before[key], steps.length, query.step)}</span>}
              </button>
            ))}
          </div>
          {total.pageviews > 0 && <ViewToggle view={view} onChange={setView} label="visits over time" className="shrink-0" />}
          </div>
          {total.pageviews > 0 ? (
            <Columns steps={steps} metric={metric} step={query.step} view={view} />
          ) : (
            <p className="mt-8 rounded-md bg-muted p-6">{filtered ? "No visits match these filters. Clear one, or choose a longer period." : "No visits in this period. New ones show up here a few minutes after they happen."}</p>
          )}
        </Section>
        {total.pageviews > 0 && (
          <div className="grid items-start gap-6 xl:grid-cols-2">
            {COLUMNS.map((keys) => (
              <div key={keys[0]} className="flex min-w-0 flex-col gap-6">
                {keys.map((key) => (
                  <Ranking key={key} title={DIMENSIONS[key].title} items={lists[key]} metric={metric} chosen={choice.filters[key]} onPick={(value) => setFilter(key, value)} />
                ))}
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );
}

function compare(now: number, then: number, length: number, step: Query["step"]) {
  const past = `the ${length} ${step}s before`;
  if (then === 0) return `None in ${past}`;
  const change = Math.round(((now - then) / then) * 100);
  return change === 0 ? `Same as ${past}` : `${count(Math.abs(change))}% ${change > 0 ? "more" : "fewer"} than ${past}`;
}

function Labelled({ label, className, children }: { label: string; className?: string; children: (id: string) => React.ReactNode }) {
  const id = useId();
  return (
    <Field className={`min-w-0 ${className ?? ""}`}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      {children(id)}
    </Field>
  );
}

function Pick({ label, value, options, onChange, className }: { label: string; value: string; options: { value: string; label: string }[]; onChange: (value: string) => void; className?: string }) {
  return (
    <Labelled label={label} className={className}>
      {(id) => <SelectBox id={id} value={value} onValueChange={onChange} options={options} className={value && options[0].value === "" ? "border-primary font-semibold" : undefined} />}
    </Labelled>
  );
}

/** The chart shows the chosen number; the table shows both, one row per hour or day. */
function Columns({ steps, metric, step, view }: { steps: Step[]; metric: Metric; step: Query["step"]; view: ChartView }) {
  const name = METRICS.find(([key]) => key === metric)![1];
  return (
    <ColumnChart
      className="mt-6"
      view={view}
      height={240}
      label={`${name} for each ${step}`}
      series={view === "table" ? METRICS.map(([key, label]) => ({ key, label })) : [{ key: metric, label: name }]}
      data={steps.map((s) => ({ key: String(s.at), short: s.short, long: s.long, visitors: s.visitors, pageviews: s.pageviews }))}
    />
  );
}

const SHORT = 8;

/** A list from most to least. Choosing a row filters the whole page by it, choosing it again lets go. */
function Ranking({ title, items, metric, chosen, onPick }: { title: string; items: Item[]; metric: Metric; chosen?: string; onPick: (value: string) => void }) {
  const [all, setAll] = useState(false);
  const sorted = items.toSorted((a, b) => Number(a.value === null) - Number(b.value === null) || b[metric] - a[metric]);
  const unit = METRICS.find(([key]) => key === metric)![1];
  const shown = all ? sorted : sorted.slice(0, SHORT);
  return (
    <Section
      title={title}
      action={<span className="text-sm text-muted-foreground">{unit}</span>}
      footer={
        sorted.length > SHORT ? (
          <Button type="button" variant="link" className="px-0" aria-expanded={all} onClick={() => setAll(!all)}>
            {all ? "Show fewer" : `Show all ${sorted.length}`}
          </Button>
        ) : undefined
      }
    >
      <BarList
        rows={shown.map((item) => ({ key: item.value ?? "", label: item.label, note: item.detail, value: item[metric] }))}
        format={count}
        chosen={chosen}
        onPick={onPick}
        empty="Nothing here yet."
      />
    </Section>
  );
}
