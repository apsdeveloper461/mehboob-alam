import type { CSSProperties } from "react";
import { LAYERS, type Content } from "@/lib/content/schema";
import { StarMark } from "./star-mark";

/** Two rows of tools running past each other. They speed up as the page scrolls. */
export function Marquee({ skills }: { skills: Content["skills"] }) {
  const all = LAYERS.flatMap((layer) => skills[layer].map((name) => ({ layer, name })));
  if (all.length < 8) return null;
  const half = Math.ceil(all.length / 2);
  // Deal them out alternately, so every row carries all four colours.
  const rows = [all.filter((_, i) => i % 2 === 0).slice(0, half), all.filter((_, i) => i % 2 === 1)];
  return (
    <div className="marquee space-y-3 border-y border-line py-6 md:space-y-4 md:py-8" aria-hidden="true">
      {rows.map((row, r) => (
        <div key={r} className="marquee-track" data-drift data-back={r === 1 || undefined} style={{ "--time": `${row.length * 4.2}s` } as CSSProperties}>
          {[0, 1].map((copy) => (
            <div key={copy} className="flex shrink-0">
              {row.map(({ layer, name }) => (
                <span key={name} data-layer={layer} className="display-sm flex items-center whitespace-nowrap text-2xl md:text-4xl">
                  {name}
                  <StarMark className="mx-5 size-4 text-(--c) md:mx-8 md:size-5" />
                </span>
              ))}
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
