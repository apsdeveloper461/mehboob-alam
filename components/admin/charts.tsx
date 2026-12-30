"use client";

import Link from "next/link";
import { useId, useState } from "react";
import { count } from "@/lib/format";


/** Round steps up to just past the highest value: 0, 5, 10 or 0, 200, 400… */
function ticksFor(highest: number) {
  if (highest <= 0) return [0, 1];
  const rough = highest / 4;
  const power = 10 ** Math.floor(Math.log10(Math.max(rough, 1)));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * power).find((s) => s >= rough && Number.isInteger(s)) ?? power * 10;
  const ticks = [0];
  while (ticks.at(-1)! < highest) ticks.push(ticks.at(-1)! + step);
  return ticks;
}

export type Point = { key: string; short: string; long: string; value: number };

/**
 * One series as columns, with a dashed target line when there is one. Hover, touch or the
 * arrow keys read each column; "Show as a table" gives every number.
 */
export function ColumnChart({ points, unit, target, height = "h-44", label }: { points: Point[]; unit: [one: string, many: string]; target?: { value: number; name: string }; height?: string; label: string }) {
  const [picked, setPicked] = useState<number | null>(null);
  const tableId = useId();
  const highest = Math.max(...points.map((p) => p.value), target?.value ?? 0);
  const ticks = ticksFor(highest);
  const top = ticks.at(-1)!;
  const best = points.reduce((a, b) => (b.value > a.value ? b : a), points[0]);
  const every = Math.ceil(points.length / 6);
  const active = picked !== null ? points[picked] : undefined;
  const word = (n: number) => (n === 1 ? unit[0] : unit[1]);

  const follow = (e: React.PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    setPicked(Math.min(points.length - 1, Math.max(0, Math.floor(((e.clientX - box.left) / box.width) * points.length))));
  };
  const walk = (e: React.KeyboardEvent) => {
    const to = { ArrowLeft: (picked ?? points.length) - 1, ArrowRight: (picked ?? -1) + 1, Home: 0, End: points.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    setPicked(Math.min(points.length - 1, Math.max(0, to)));
  };

  return (
    <div>
      <div className="grid grid-cols-[auto_1fr] gap-x-3 pt-14">
        <div aria-hidden="true" className={`relative ${height} min-w-5 text-right text-sm tabular-nums text-ink-soft`}>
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
          aria-label={`${label}. ${best.value ? `The most was ${count(best.value)} ${word(best.value)}, ${best.long}.` : `No ${unit[1]} yet.`}${target ? ` ${target.name}: ${count(target.value)}.` : ""} Use the left and right arrow keys to read each one.`}
          aria-describedby={tableId}
          className={`relative ${height} touch-pan-y focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cobalt`}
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
            {points.map((p, i) => (
              <span key={p.key} className={`flex flex-1 items-end justify-center px-px ${picked === i ? "bg-cobalt/10" : ""}`}>
                <span className="w-3/5 max-w-6 rounded-t bg-cobalt transition-[height] duration-300 motion-reduce:transition-none" style={{ height: `${(p.value / top) * 100}%` }} />
              </span>
            ))}
          </div>
          {target && target.value > 0 && (
            <div aria-hidden="true" className="pointer-events-none absolute inset-x-0" style={{ bottom: `${(target.value / top) * 100}%` }}>
              <span className="block border-t-[1.5px] border-dashed border-ink-soft" />
              <span className="absolute right-0 bottom-1 rounded bg-paper/90 px-1 text-sm leading-none text-ink-soft">
                {target.name} {count(target.value)}
              </span>
            </div>
          )}
          {active && (
            <div role="status" className="pointer-events-none absolute bottom-full mb-2 w-44 -translate-x-1/2 rounded-md bg-ink px-3 py-2 text-sm leading-snug text-invert" style={{ left: `clamp(5.5rem, ${((picked! + 0.5) / points.length) * 100}%, calc(100% - 5.5rem))` }}>
              <span className="block">{active.long}</span>
              <strong>{count(active.value)}</strong> {word(active.value)}
            </div>
          )}
        </div>
        <div aria-hidden="true" className="col-start-2 mt-2 flex h-6 text-sm text-ink-soft">
          {points.map((p, i) => (
            <span key={p.key} className="relative flex-1">
              {(points.length - 1 - i) % every === 0 && <span className="absolute left-1/2 -translate-x-1/2 whitespace-nowrap">{p.short}</span>}
            </span>
          ))}
        </div>
      </div>
      <details className="mt-3 text-base">
        <summary className="link w-fit text-sm font-semibold">Show as a table</summary>
        <div id={tableId} className="mt-3 max-h-72 overflow-y-auto" tabIndex={0} role="region" aria-label={`${label} as a table`}>
          <table className="w-full max-w-md text-sm tabular-nums">
            <tbody>
              {points.map((p) => (
                <tr key={p.key} className="border-t border-line">
                  <td className="py-1.5 pr-4">{p.long}</td>
                  <td className="py-1.5 pl-4 text-right">{count(p.value)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}

export type Bar = { key: string; label: string; value: number; note?: string; href?: string };

/** A ranked list of bars sharing one scale, each with its number at the end. */
export function BarList({ rows, empty }: { rows: Bar[]; empty: string }) {
  const most = Math.max(1, ...rows.map((r) => r.value));
  if (!rows.some((r) => r.value > 0)) return <p className="text-ink-soft">{empty}</p>;
  return (
    <ul className="-mx-2">
      {rows.map((r) => {
        const inside = (
          <>
            <span className="flex items-baseline justify-between gap-4">
              <span className="min-w-0 font-medium">
                {r.label}
                {r.note && <span className="ml-2 text-sm text-ink-soft">{r.note}</span>}
              </span>
              <span className="shrink-0 font-semibold tabular-nums">{count(r.value)}</span>
            </span>
            <span aria-hidden="true" className="mt-1.5 block h-2 rounded-full bg-glaze">
              <span className="block h-full rounded-full bg-cobalt" style={{ width: `${(r.value / most) * 100}%` }} />
            </span>
          </>
        );
        const shape = "block rounded-md px-2 py-2 text-base";
        return (
          <li key={r.key}>
            {r.href ? (
              <Link href={r.href} className={`${shape} hover:bg-glaze`}>
                {inside}
              </Link>
            ) : (
              <div className={shape}>{inside}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** A big number with what it is and, when given, how it compares. */
export function Stat({ label, value, detail, href, progress }: { label: string; value: string; detail?: string; href?: string; progress?: number }) {
  const body = (
    <>
      <span className="block font-semibold">{label}</span>
      <span className="mt-1 block text-4xl font-bold">{value}</span>
      {detail && <span className="mt-1 block text-sm text-ink-soft">{detail}</span>}
      {progress !== undefined && (
        <span className="mt-3 block h-2 overflow-hidden rounded-full bg-glaze" role="img" aria-label={`${Math.round(Math.min(progress, 1) * 100)}% of the target`}>
          <span className={`block h-full rounded-full ${progress >= 1 ? "bg-[#0f9d9a]" : "bg-cobalt"}`} style={{ width: `${Math.min(progress, 1) * 100}%` }} />
        </span>
      )}
    </>
  );
  const shape = "block h-full rounded-lg bg-paper p-5";
  return href ? (
    <Link href={href} className={`${shape} transition-shadow hover:shadow-[0_0_0_2px_var(--color-cobalt)]`}>
      {body}
    </Link>
  ) : (
    <div className={shape}>{body}</div>
  );
}
