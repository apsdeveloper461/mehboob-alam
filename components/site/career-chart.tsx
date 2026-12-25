import Link from "next/link";
import type { CSSProperties } from "react";
import type { Experience } from "@/lib/content/schema";
import { formatMonth, formatRange } from "@/lib/site";

const LANES = [
  { type: "work", label: "Work", bar: "bg-ink" },
  { type: "leadership", label: "Leading", bar: "bg-ink-soft" },
  { type: "education", label: "Studying", bar: "bg-line" },
] as const;

const index = (month: string) => {
  const [y, m] = month.split("-").map(Number);
  return y * 12 + m - 1;
};

type Dot = { slug: string; title: string; date: string; main: boolean };

/** Jobs, study and every project on one time axis. Shown from laptop size up; the list below covers phones and tablets. */
export function CareerChart({ experience, projects, now }: { experience: Experience[]; projects: Dot[]; now: string }) {
  const from = Math.min(...projects.map((p) => index(p.date)), index(now) - 24);
  const to = index(now) + 1;
  const span = to - from;
  /** Time runs left to right when the chart draws itself, too. */
  const wait = (i: number, extra: number) => ({ "--wait": `${(((i - from) / span) * 0.9 + extra).toFixed(2)}s` }) as CSSProperties;
  const at = (i: number) => `${((i - from) / span) * 100}%`;
  const years = Array.from({ length: Math.floor(to / 12) - Math.floor(from / 12) + 1 }, (_, i) => Math.floor(from / 12) + i).filter(
    // A year that has only just begun has no room for its label.
    (y) => y * 12 >= from && to - y * 12 >= 3,
  );

  const lanes = LANES.map((lane) => {
    const rows: number[] = [];
    const bars = experience
      .filter((e) => e.type === lane.type && (e.end ? index(e.end) : to) > from)
      .sort((a, b) => a.start.localeCompare(b.start))
      .map((e) => {
        const start = Math.max(from, index(e.start));
        const end = Math.min(to, e.end ? index(e.end) + 1 : to);
        const label = e.org;
        const room = label.length * 0.36 + 0.8;
        const inside = end - start >= label.length * 0.42 + 1;
        // A label that won't fit inside goes after the bar, or before it when the chart ends there.
        const before = !inside && end + room > to;
        const reach = inside || before ? end : end + room;
        let row = rows.findIndex((r) => r <= (before ? start - room : start));
        if (row === -1) row = rows.push(0) - 1;
        rows[row] = reach;
        return { e, start, end, label, inside, before, row };
      });
    return { ...lane, bars, rows: Math.max(1, rows.length) };
  });

  const stacks = new Map<number, Dot[]>();
  for (const p of [...projects].sort((a, b) => Number(b.main) - Number(a.main))) {
    const key = index(p.date);
    stacks.set(key, [...(stacks.get(key) ?? []), p]);
  }
  const tallest = Math.max(1, ...[...stacks.values()].map((s) => s.length));

  return (
    <div data-reveal="chart" className="chart hidden lg:grid lg:grid-cols-[6.5rem_1fr]">
      <div aria-hidden="true" />
      <div className="relative h-8" aria-hidden="true">
        {years.map((y) => (
          <span key={y} className="absolute font-bold" style={{ left: at(y * 12) }}>
            {y}
          </span>
        ))}
      </div>
      {lanes.map((lane) => (
        <div key={lane.type} className="contents">
          <p className="border-t border-line py-3 font-semibold text-ink-soft">{lane.label}</p>
          <div className="relative border-t border-line py-3">
            {years.map((y) => (
              <span key={y} aria-hidden="true" className="absolute inset-y-0 w-px bg-line" style={{ left: at(y * 12) }} />
            ))}
            <div className="relative" style={{ height: `${lane.rows * 2.75 - 0.35}rem` }}>
              {lane.bars.map((b, i) => (
                <div
                  key={b.e.id}
                  className="absolute h-9"
                  style={{ left: at(b.start), width: `${((b.end - b.start) / span) * 100}%`, top: `${b.row * 2.75}rem` }}
                  title={`${b.e.role}, ${b.e.org}. ${formatRange(b.e.start, b.e.end, b.e.type === "education")}`}
                >
                  <span className={`chart-bar absolute inset-y-0 left-0 right-0.5 rounded-md ${lane.bar}`} style={wait(b.start, i * 0.03)} />
                  <span
                    className={`absolute inset-y-0 flex items-center whitespace-nowrap px-3 text-base font-semibold ${
                      b.inside ? (lane.type === "education" ? "left-0 text-ink" : "left-0 text-invert") : b.before ? "right-full pr-2 text-ink" : "left-full pl-2 text-ink"
                    }`}
                  >
                    {b.label}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      ))}
      <p className="border-y border-line py-3 font-semibold text-ink-soft">Building</p>
      <div className="relative border-y border-line py-3">
        {years.map((y) => (
          <span key={y} aria-hidden="true" className="absolute inset-y-0 w-px bg-line" style={{ left: at(y * 12) }} />
        ))}
        <ul className="relative" style={{ height: `${tallest * 1.25}rem` }}>
          {[...stacks].map(([month, items]) =>
            items.map((p, i) => (
              <li
                key={p.slug}
                className="chart-dot absolute"
                style={{ left: at(month), bottom: `${i * 1.25}rem`, width: `${100 / span}%`, ...wait(month, i * 0.06) }}
              >
                <Link
                  href={`/work/${p.slug}`}
                  title={`${p.title}, ${formatMonth(p.date)}`}
                  aria-label={`${p.title}, ${formatMonth(p.date)}`}
                  className="group/dot relative block size-5 p-0.5"
                >
                  <span
                    className={`block size-full rounded-[3px] transition-transform duration-300 group-hover/dot:scale-150 ${
                      p.main ? "bg-cobalt" : "shadow-[inset_0_0_0_2px_var(--color-ink-soft)]"
                    }`}
                  />
                </Link>
              </li>
            )),
          )}
        </ul>
      </div>
      <div aria-hidden="true" />
      <p className="mt-3 flex flex-wrap gap-x-6 text-base text-ink-soft">
        <span className="inline-flex items-center gap-2">
          <span className="size-3.5 rounded-[3px] bg-cobalt" aria-hidden="true" /> Client work or own product
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="size-3.5 rounded-[3px] shadow-[inset_0_0_0_2px_var(--color-ink-soft)]" aria-hidden="true" /> University or practice
        </span>
      </p>
    </div>
  );
}
