"use client";

import { animate, useMotionValue, useReducedMotion, useScroll, useTransform } from "motion/react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { LAYER_LABELS, LAYERS, type LayerKey, type Project } from "@/lib/content/schema";
import { LayerStack } from "./layer-stack";

export type StackItem = {
  slug: string;
  title: string;
  layers: Project["layers"];
  screen: { src: string; alt: string };
  tile: string;
};

/** The hero piece: real products, pulled apart. With one item it works as a figure on a project page. */
export function StackExplorer({ items, priority }: { items: StackItem[]; priority?: boolean }) {
  const reduced = useReducedMotion();
  const [index, setIndex] = useState(0);
  const [active, setActive] = useState<LayerKey | null>(null);
  const switching = useRef(false);
  const wrap = useRef<HTMLDivElement>(null);
  const open = useMotionValue(0);
  const { scrollYProgress } = useScroll({ target: wrap, offset: ["start start", "end start"] });
  // The sheets settle back into one block as the piece scrolls away.
  const spread = useTransform([open, scrollYProgress], ([o, s]: number[]) => o * (1 - Math.min(1, s * 1.35)));

  useEffect(() => {
    if (reduced) {
      open.set(1);
      return;
    }
    const controls = animate(open, 1, { type: "spring", stiffness: 55, damping: 13, delay: 0.45 });
    return () => controls.stop();
  }, [open, reduced]);

  async function choose(next: number) {
    if (next === index || switching.current) return;
    switching.current = true;
    setActive(null);
    if (!reduced) await animate(open, 0, { duration: 0.32, ease: [0.5, 0, 0.75, 0] });
    setIndex(next);
    switching.current = false;
    if (!reduced) animate(open, 1, { type: "spring", stiffness: 70, damping: 13, delay: 0.08 });
  }

  const item = items[index];
  if (!item) return null;
  const present = LAYERS.filter((l) => item.layers[l].tools.length > 0);
  const shown = active ? item.layers[active] : null;

  return (
    <div ref={wrap}>
      <LayerStack
        layers={item.layers}
        screen={item.screen}
        tile={item.tile}
        active={active}
        onSelect={setActive}
        spread={spread}
        pulseKey={item.slug}
        priority={priority}
      />
      <div className="relative z-10 mx-auto max-w-2xl">
        {items.length > 1 && (
          <div role="group" aria-label="Choose a product to take apart" className="flex flex-wrap justify-center gap-x-5 gap-y-1">
            {items.map((it, i) => (
              <button
                key={it.slug}
                type="button"
                aria-pressed={i === index}
                onClick={() => choose(i)}
                className="border-b-[3px] border-transparent py-1.5 font-semibold text-ink-soft transition-colors hover:text-ink aria-pressed:border-ink aria-pressed:text-ink"
              >
                {it.title}
              </button>
            ))}
          </div>
        )}
        <div role="group" aria-label={`Layers of ${item.title}`} className="mt-4 flex flex-wrap justify-center gap-2">
          {present.map((layer) => (
            <button
              key={layer}
              type="button"
              data-layer={layer}
              aria-pressed={active === layer}
              onClick={() => setActive(active === layer ? null : layer)}
              className="inline-flex min-h-10 items-center gap-2 rounded-md bg-paper in-[.bg-paper]:bg-glaze px-3 text-sm font-semibold transition-shadow aria-pressed:shadow-[inset_0_0_0_2px_var(--c)]"
            >
              <span className="size-3 bg-(--c)" />
              {LAYER_LABELS[layer]}
            </button>
          ))}
        </div>
        <p aria-live="polite" className="mx-auto mt-3 min-h-14 max-w-lg text-center text-base text-ink-soft">
          {shown ? (
            <>
              <strong className="font-semibold text-ink">{shown.tools.join(", ")}.</strong> {shown.note}
            </>
          ) : items.length > 1 ? (
            <>
              Pick a layer to pull it out, or{" "}
              <Link href={`/work/${item.slug}`} className="link font-semibold text-ink">
                read about {item.title}
              </Link>
              .
            </>
          ) : (
            "Pick a layer to pull it out."
          )}
        </p>
      </div>
    </div>
  );
}
