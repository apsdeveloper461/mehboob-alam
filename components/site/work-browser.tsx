"use client";

import { AnimatePresence, LayoutGroup, motion } from "motion/react";
import { useMemo, useState, type CSSProperties } from "react";
import { KIND_LABELS, KINDS, LAYER_LABELS, LAYERS, type Kind, type LayerKey } from "@/lib/content/schema";
import type { ProjectCard } from "@/lib/projects";

type Item = { card: ProjectCard; node: React.ReactNode };

/** Filters and search over every project. Cards are rendered on the server and passed in. */
export function WorkBrowser({ items }: { items: Item[] }) {
  const [kind, setKind] = useState<Kind | "all">("all");
  const [layer, setLayer] = useState<LayerKey | null>(null);
  const [query, setQuery] = useState("");

  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const matches = useMemo(
    () =>
      items.filter(({ card }) => {
        if (kind !== "all" && card.kind !== kind) return false;
        if (layer && !card.layers.includes(layer)) return false;
        const text = `${card.title} ${card.tagline} ${card.tools.join(" ")} ${card.date}`.toLowerCase();
        return words.every((w) => text.includes(w));
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [items, kind, layer, query],
  );
  const count = (k: Kind | "all") => items.filter(({ card }) => k === "all" || card.kind === k).length;

  return (
    <>
      <div className="mt-10 grid gap-5 border-b border-line pb-8 lg:grid-cols-[1fr_20rem] lg:items-end">
        <div className="space-y-4">
          <div role="group" aria-label="Type of project" className="flex flex-wrap gap-x-6 gap-y-1">
            {(["all", ...KINDS] as const).map((k) => (
              <button
                key={k}
                type="button"
                aria-pressed={kind === k}
                onClick={() => setKind(k)}
                className="relative py-1.5 text-lg font-semibold text-ink-soft transition-colors hover:text-ink aria-pressed:text-ink"
              >
                {kind === k && (
                  <motion.span layoutId="kind-mark" className="absolute inset-x-0 -bottom-0.5 h-[3px] rounded-full bg-ink" transition={{ type: "spring", stiffness: 420, damping: 34 }} />
                )}
                {k === "all" ? "Everything" : KIND_LABELS[k]} <span className="font-normal">{count(k)}</span>
              </button>
            ))}
          </div>
          <div role="group" aria-label="Layer" className="flex flex-wrap gap-2">
            {LAYERS.map((l) => (
              <button
                key={l}
                type="button"
                data-layer={l}
                aria-pressed={layer === l}
                onClick={() => setLayer(layer === l ? null : l)}
                className="inline-flex min-h-10 items-center gap-2 rounded-md bg-paper px-3 text-sm font-semibold transition-shadow hover:shadow-[inset_0_0_0_2px_var(--color-line)] aria-pressed:shadow-[inset_0_0_0_2px_var(--c)]"
              >
                <span className="size-3 rounded-sm bg-(--c)" />
                {LAYER_LABELS[l]}
              </button>
            ))}
          </div>
        </div>
        <label className="block font-semibold">
          Search
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Next.js, Stripe, C++"
            className="mt-1.5 w-full rounded-md border-2 border-line bg-paper px-4 py-2.5 font-normal placeholder:text-ink-soft/80 focus:border-cobalt focus:outline-none"
          />
        </label>
      </div>
      <p role="status" className="mt-6 text-ink-soft">
        {matches.length === 1 ? "1 project" : `${matches.length} projects`}
      </p>
      <LayoutGroup>
        <ul className="mt-6 grid gap-x-10 gap-y-14 sm:grid-cols-2 lg:grid-cols-3">
          <AnimatePresence mode="popLayout" initial={false}>
            {matches.map(({ card, node }, i) => (
              <motion.li
                key={card.slug}
                layout="position"
                initial={{ opacity: 0, scale: 0.94 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.94 }}
                transition={{ duration: 0.38, ease: [0.22, 1, 0.36, 1] }}
              >
                <div data-reveal="tip" style={{ "--i": i % 3 } as CSSProperties}>
                  {node}
                </div>
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
      </LayoutGroup>
      {matches.length === 0 && (
        <div className="py-16">
          <p className="display-sm text-2xl">No projects match that</p>
          <button
            type="button"
            className="btn btn-line mt-5"
            onClick={() => {
              setKind("all");
              setLayer(null);
              setQuery("");
            }}
          >
            Clear filters
          </button>
        </div>
      )}
    </>
  );
}
