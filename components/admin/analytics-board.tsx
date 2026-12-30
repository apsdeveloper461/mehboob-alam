"use client";

import { X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useOptimistic, useState, useTransition } from "react";
import type { Counts } from "@/lib/analytics";
import { DIMENSION_KEYS, DIMENSIONS, RANGES, toSearch, type Dimension, type Query, type Range } from "@/lib/analytics-query";
import { inputClass } from "./form";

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

  const change = (next: Partial<Choice>) =>
    go(() => {
      const full = { ...choice, ...next };
      setChoice(full);
      router.push(`/admin/analytics${toSearch(full)}`, { scroll: false });
    });
  const setFilter = (key: Dimension, value: string) => change({ filters: { ...choice.filters, [key]: value || undefined } });
  const filtered = DIMENSION_KEYS.some((key) => choice.filters[key]);
  const setDay = (key: "from" | "to") => (e: React.ChangeEvent<HTMLInputElement>) => e.target.value && e.target.validity.valid && change({ [key]: e.target.value });

  return (
    <>
      <section aria-label="Filters" className="mb-6 rounded-lg bg-paper p-5 md:p-7">
        <div className="grid grid-cols-2 gap-x-4 gap-y-4 lg:grid-cols-4 2xl:grid-cols-8">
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
              <>
                <Labelled label="From">
                  {(id) => <input key={choice.from} id={id} type="date" defaultValue={choice.from} min={query.oldest} max={query.today} onChange={setDay("from")} className={inputClass} />}
                </Labelled>
                <Labelled label="To">
                  {(id) => <input key={choice.to} id={id} type="date" defaultValue={choice.to} min={query.oldest} max={query.today} onChange={setDay("to")} className={inputClass} />}
                </Labelled>
              </>
            )}
            {filtered && (
              <button type="button" className="link min-h-11 font-semibold" onClick={() => change({ filters: {} })}>
                Clear filters
              </button>
            )}
          </div>
        )}
        <p role="status" className="sr-only">
          {busy ? "Getting the numbers" : `${count(total.visitors)} visitors and ${count(total.pageviews)} page views`}
        </p>
      </section>

      <div aria-busy={busy} className={`transition-opacity ${busy ? "opacity-50" : ""}`}>
        <section aria-label="Over time" className="mb-6 rounded-lg bg-paper p-5 md:p-7">
          <div role="group" aria-label="Show" className="grid grid-cols-2 gap-x-5 md:flex md:gap-x-10">
            {METRICS.map(([key, label]) => (
              <button key={key} type="button" aria-pressed={metric === key} onClick={() => setMetric(key)} className="border-b-[3px] border-transparent pb-2 text-left text-ink-soft hover:text-ink aria-pressed:border-cobalt aria-pressed:text-ink">
                <span className="block text-base font-semibold">{label}</span>
                <span className="display-sm mt-1 block text-4xl md:text-5xl">{count(total[key])}</span>
                {before && <span className="mt-1.5 block text-base text-ink-soft">{compare(total[key], before[key], steps.length, query.step)}</span>}
              </button>
            ))}
          </div>
          {total.pageviews > 0 ? (
            <Columns steps={steps} metric={metric} step={query.step} />
          ) : (
            <p className="mt-8 rounded-md bg-glaze p-6">{filtered ? "No visits match these filters. Clear one, or choose a longer period." : "No visits in this period. New ones show up here a few minutes after they happen."}</p>
          )}
        </section>
        {total.pageviews > 0 && (
          <div className="grid items-start gap-6 xl:grid-cols-2">
            {COLUMNS.map((keys) => (
              <div key={keys[0]} className="min-w-0 space-y-6">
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
    <div className={`min-w-0 ${className ?? ""}`}>
      <label htmlFor={id} className="mb-1.5 block text-base font-semibold">
        {label}
      </label>
      {children(id)}
    </div>
  );
}

function Pick({ label, value, options, onChange, className }: { label: string; value: string; options: { value: string; label: string }[]; onChange: (value: string) => void; className?: string }) {
  return (
    <Labelled label={label} className={className}>
      {(id) => (
        <select id={id} value={value} onChange={(e) => onChange(e.target.value)} className={`${inputClass} truncate ${value && options[0].value === "" ? "border-cobalt font-semibold" : ""}`}>
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      )}
    </Labelled>
  );
}

/** Whole numbers from zero up to just past the highest column. */
function ticksFor(highest: number) {
  const rough = Math.max(highest, 1) / 4;
  const power = 10 ** Math.floor(Math.log10(rough));
  const size = Math.max(1, [1, 2, 5, 10].map((n) => n * power).find((n) => n >= rough)!);
  return Array.from({ length: Math.ceil(Math.max(highest, 1) / size) + 1 }, (_, i) => i * size);
}

function Columns({ steps, metric, step }: { steps: Step[]; metric: Metric; step: Query["step"] }) {
  const [picked, setPicked] = useState<number | null>(null);
  const name = METRICS.find(([key]) => key === metric)![1];
  const highest = steps.reduce((best, s) => (s[metric] > best[metric] ? s : best), steps[0]);
  const ticks = ticksFor(highest[metric]);
  const top = ticks.at(-1)!;
  const every = Math.ceil(steps.length / 5);
  const active = picked !== null ? steps[picked] : undefined;

  const follow = (e: React.PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    setPicked(Math.min(steps.length - 1, Math.max(0, Math.floor(((e.clientX - box.left) / box.width) * steps.length))));
  };
  const walk = (e: React.KeyboardEvent) => {
    const to = { ArrowLeft: (picked ?? steps.length) - 1, ArrowRight: (picked ?? -1) + 1, Home: 0, End: steps.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    setPicked(Math.min(steps.length - 1, Math.max(0, to)));
  };

  return (
    <>
      <div className="grid grid-cols-[auto_1fr] gap-x-3 pt-18">
        <div aria-hidden="true" className="relative h-56 min-w-6 text-right text-sm text-ink-soft">
          <span className="invisible">{count(top)}</span>
          {ticks.map((t) => (
            <span key={t} className="absolute right-0 translate-y-1/2 leading-none" style={{ bottom: `${(t / top) * 100}%` }}>
              {count(t)}
            </span>
          ))}
        </div>
        <div
          tabIndex={0}
          role="group"
          aria-label={`${name} for each ${step}. The most was ${count(highest[metric])}, on ${highest.long}. Use the left and right arrow keys to read each one.`}
          className="relative h-56"
          onPointerMove={follow}
          onPointerDown={follow}
          onPointerLeave={(e) => e.pointerType === "mouse" && setPicked(null)}
          onKeyDown={walk}
          onBlur={() => setPicked(null)}
        >
          {ticks.map((t) => (
            <span key={t} aria-hidden="true" className="absolute inset-x-0 h-px bg-line" style={{ bottom: `${(t / top) * 100}%` }} />
          ))}
          <div aria-hidden="true" className="absolute inset-0 flex">
            {steps.map((s, i) => (
              <span key={s.at} className={`flex flex-1 items-end justify-center px-px ${picked === i ? "bg-cobalt/10" : ""}`}>
                <span className="w-4/5 max-w-6 rounded-t bg-cobalt transition-[height] duration-300 ease-glide motion-reduce:transition-none" style={{ height: `${(s[metric] / top) * 100}%` }} />
              </span>
            ))}
          </div>
          {active && (
            <div role="status" className="pointer-events-none absolute bottom-full mb-2 w-56 -translate-x-1/2 rounded-md bg-ink px-3 py-2 text-sm leading-snug text-invert" style={{ left: `clamp(7rem, ${((picked! + 0.5) / steps.length) * 100}%, calc(100% - 7rem))` }}>
              <span className="block">{active.long}</span>
              {METRICS.map(([key, label]) => (
                <span key={key} className="mr-3 inline-block">
                  <strong>{count(active[key])}</strong> {active[key] === 1 ? label.toLowerCase().slice(0, -1) : label.toLowerCase()}
                </span>
              ))}
            </div>
          )}
        </div>
        <div aria-hidden="true" className="col-start-2 mt-2 flex h-6 text-sm text-ink-soft">
          {steps.map((s, i) => (
            <span key={s.at} className="relative flex-1">
              {(steps.length - 1 - i) % every === 0 && <span className="absolute left-1/2 -translate-x-1/2 whitespace-nowrap">{s.short}</span>}
            </span>
          ))}
        </div>
      </div>
      <details className="mt-5 text-base">
        <summary className="link w-fit font-semibold">Show as a table</summary>
        <div className="mt-4 max-h-96 max-w-xl overflow-y-auto" tabIndex={0} role="region" aria-label="Numbers as a table">
          <table className="w-full tabular-nums">
            <thead>
              <tr className="text-left">
                <th className="py-2 pr-4 font-semibold">{step === "hour" ? "Hour, Pakistan time" : "Day"}</th>
                {METRICS.map(([key, label]) => (
                  <th key={key} className="py-2 pl-4 text-right font-semibold">
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {steps.map((s) => (
                <tr key={s.at} className="border-t border-line">
                  <td className="py-2 pr-4">{s.long}</td>
                  {METRICS.map(([key]) => (
                    <td key={key} className="py-2 pl-4 text-right">
                      {count(s[key])}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </>
  );
}

const SHORT = 8;

/** A list from most to least. Choosing a row filters the whole page by it, choosing it again lets go. */
function Ranking({ title, items, metric, chosen, onPick }: { title: string; items: Item[]; metric: Metric; chosen?: string; onPick: (value: string) => void }) {
  const [all, setAll] = useState(false);
  const sorted = items.toSorted((a, b) => Number(a.value === null) - Number(b.value === null) || b[metric] - a[metric]);
  const most = Math.max(1, ...items.map((i) => i[metric]));
  const unit = METRICS.find(([key]) => key === metric)![1];
  return (
    <section className="rounded-lg bg-paper p-5 md:p-7">
      <div className="mb-3 flex items-baseline justify-between gap-4">
        <h2 className="text-xl font-bold">{title}</h2>
        <span className="text-base text-ink-soft">{unit}</span>
      </div>
      <ul className="-mx-2">
        {(all ? sorted : sorted.slice(0, SHORT)).map((item) => {
          const on = item.value !== null && item.value === chosen;
          const row = (
            <>
              <span className="flex items-baseline justify-between gap-4">
                <span className="min-w-0 break-words">
                  <span className="font-medium">{item.label}</span>
                  {item.detail && <span className="ml-2 text-sm break-all text-ink-soft">{item.detail}</span>}
                </span>
                <span className="flex shrink-0 items-center gap-2 font-semibold">
                  {count(item[metric])}
                  {on && <X size={16} aria-hidden="true" />}
                </span>
              </span>
              <span aria-hidden="true" className="mt-1.5 block h-1.5 rounded-r bg-cobalt" style={{ width: `${(item[metric] / most) * 100}%` }} />
            </>
          );
          const shape = "block w-full rounded-md px-2 py-2 text-left text-base";
          return (
            <li key={item.value ?? "rest"}>
              {item.value === null ? (
                <div className={shape}>{row}</div>
              ) : (
                <button type="button" aria-pressed={on} title={on ? "Stop filtering by this" : "Show only this"} onClick={() => onPick(on ? "" : item.value!)} className={`${shape} hover:bg-glaze aria-pressed:bg-glaze`}>
                  {row}
                </button>
              )}
            </li>
          );
        })}
      </ul>
      {sorted.length > SHORT && (
        <button type="button" aria-expanded={all} onClick={() => setAll(!all)} className="link mt-3 min-h-11 font-semibold">
          {all ? "Show fewer" : `Show all ${sorted.length}`}
        </button>
      )}
    </section>
  );
}
