"use client";

import { useScroll, useSpring, useTransform } from "motion/react";
import { useRef, useState } from "react";
import { LAYER_LABELS, LAYERS, type LayerKey, type Project } from "@/lib/content/schema";
import { LayerStack } from "./layer-stack";

export type StackItem = {
  slug: string;
  title: string;
  layers: Project["layers"];
  screen: { src: string; alt: string };
};

/** One product that comes apart as it scrolls into view. Each layer can be pulled out and read about. */
export function StackExplorer({ item }: { item: StackItem }) {
  const [active, setActive] = useState<LayerKey | null>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: wrap, offset: ["start 90%", "center 55%"] });
  const spread = useSpring(useTransform(scrollYProgress, [0, 1], [0.04, 1]), { stiffness: 90, damping: 16 });
  const shown = active ? item.layers[active] : null;

  return (
    <div ref={wrap}>
      <LayerStack layers={item.layers} screen={item.screen} active={active} onSelect={setActive} spread={spread} pulseKey={item.slug} />
      <div className="relative z-10 mx-auto max-w-2xl">
        <div role="group" aria-label={`Layers of ${item.title}`} className="mt-4 flex flex-wrap justify-center gap-2">
          {LAYERS.filter((l) => item.layers[l].tools.length > 0).map((layer) => (
            <button
              key={layer}
              type="button"
              data-layer={layer}
              aria-pressed={active === layer}
              onClick={() => setActive(active === layer ? null : layer)}
              className="inline-flex min-h-10 items-center gap-2 rounded-md bg-glaze px-3 text-sm font-semibold transition-shadow hover:shadow-[inset_0_0_0_2px_var(--color-line)] aria-pressed:shadow-[inset_0_0_0_2px_var(--c)]"
            >
              <span className="size-3 rounded-sm bg-(--c)" />
              {LAYER_LABELS[layer]}
            </button>
          ))}
        </div>
        <p aria-live="polite" className="mx-auto mt-3 min-h-14 max-w-lg text-center text-base text-ink-soft">
          {shown ? (
            <>
              <strong className="font-semibold text-ink">{shown.tools.join(", ")}.</strong> {shown.note}
            </>
          ) : (
            "Pick a layer to pull it out."
          )}
        </p>
      </div>
    </div>
  );
}
