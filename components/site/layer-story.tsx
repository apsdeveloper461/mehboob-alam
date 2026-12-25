"use client";

import { useMotionValueEvent, useScroll, useSpring, useTransform } from "motion/react";
import Link from "next/link";
import { useRef, useState, type CSSProperties } from "react";
import { LAYER_LABELS, LAYERS, type Content, type LayerKey } from "@/lib/content/schema";
import { LayerStack } from "./layer-stack";
import type { StackItem } from "./stack-explorer";

type Props = { items: StackItem[]; skills: Content["skills"]; lines: Content["copy"]["layerLines"] };

/** A real product comes apart as you scroll, one layer for each group of skills. */
export function LayerStory({ items, skills, lines }: Props) {
  const steps = LAYERS.filter((l) => skills[l].length > 0);
  const [index, setIndex] = useState(0);
  const [active, setActive] = useState<LayerKey | null>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLOListElement>(null);
  const arriving = useScroll({ target: wrap, offset: ["start 85%", "start 15%"] }).scrollYProgress;
  const reading = useScroll({ target: list, offset: ["start 62%", "end 45%"] }).scrollYProgress;
  const spread = useSpring(useTransform(arriving, [0, 1], [0.05, 1]), { stiffness: 90, damping: 16 });

  useMotionValueEvent(reading, "change", (p) => {
    setActive(p <= 0 || p >= 1 ? null : steps[Math.min(steps.length - 1, Math.floor(p * steps.length))]);
  });

  const item = items[index];
  return (
    <div ref={wrap} className={`shell grid grid-cols-[minmax(0,1fr)] gap-x-14 ${item ? "lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]" : ""}`}>
      {item && (
        <div className="min-w-0 self-start pb-10 lg:sticky lg:top-24 lg:pb-3">
          <div className="mx-auto max-w-sm sm:max-w-md lg:max-w-none">
            <LayerStack layers={item.layers} screen={item.screen} active={active} onSelect={setActive} spread={spread} pulseKey={item.slug} />
          </div>
          <div role="group" aria-label="Choose a product to take apart" className="relative z-10 mt-6 flex flex-wrap justify-center gap-x-5 gap-y-1 lg:mt-10">
            {items.map((it, i) => (
              <button
                key={it.slug}
                type="button"
                aria-pressed={i === index}
                onClick={() => setIndex(i)}
                className="shrink-0 border-b-[3px] border-transparent py-1.5 font-semibold text-ink-soft transition-colors hover:text-ink aria-pressed:border-ink aria-pressed:text-ink"
              >
                {it.title}
              </button>
            ))}
          </div>
          <p className="mt-3 text-center text-base text-ink-soft">
            <Link href={`/work/${item.slug}`} className="link font-semibold text-ink">
              Read about {item.title}
            </Link>
          </p>
        </div>
      )}
      <ol ref={list} className="space-y-6 lg:space-y-0">
        {steps.map((l) => (
          <li key={l} className="flex items-center lg:min-h-[78vh] lg:py-6">
            <div className="w-full" data-reveal="tip" data-tilt>
              <div data-layer={l} className="on-colour tilt sheen relative rounded-3xl bg-(--c) p-6 sm:p-9 lg:p-11">
                <h3 className="display text-4xl sm:text-5xl lg:text-7xl">{LAYER_LABELS[l]}</h3>
                <p className="mt-3 text-lg sm:text-xl lg:text-2xl">{lines[l]}</p>
                <ul className="chips mt-6 flex flex-wrap gap-2 sm:gap-2.5 lg:mt-8">
                  {skills[l].map((name, i) => (
                    <li
                      key={name}
                      style={{ "--i": i } as CSSProperties}
                      className={`rounded-lg px-3 py-1 text-base font-semibold sm:px-3.5 sm:py-1.5 sm:text-lg transition-transform duration-300 ease-glide hover:-translate-y-1 hover:rotate-[-2deg] ${
                        l === "data" ? "bg-night/12" : "bg-white/18"
                      }`}
                    >
                      {name}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
