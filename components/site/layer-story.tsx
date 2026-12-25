"use client";

import { useMotionValueEvent, useScroll, useSpring, useTransform } from "motion/react";
import Link from "next/link";
import { useRef, useState } from "react";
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
        <div className="sticky top-16 z-10 -mx-5 self-start bg-glaze px-5 pb-3 before:absolute before:inset-x-0 before:-top-16 before:h-16 before:bg-glaze lg:top-24 lg:before:hidden lg:mx-0 lg:bg-transparent lg:px-0">
          <div className="mx-auto max-w-[14rem] sm:max-w-xs lg:max-w-none">
            <LayerStack layers={item.layers} screen={item.screen} active={active} onSelect={setActive} spread={spread} pulseKey={item.slug} />
          </div>
          <div role="group" aria-label="Choose a product to take apart" className="relative z-10 mt-2 flex justify-start gap-x-5 overflow-x-auto [scrollbar-width:none] lg:mt-10 lg:flex-wrap lg:justify-center lg:overflow-visible">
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
          <p className="mt-3 hidden text-center text-base text-ink-soft lg:block">
            <Link href={`/work/${item.slug}`} className="link font-semibold text-ink">
              Read about {item.title}
            </Link>
          </p>
        </div>
      )}
      <ol ref={list}>
        {steps.map((l) => (
          <li key={l} className="flex min-h-[62vh] items-center py-6 lg:min-h-[78vh]">
            <div className="w-full" data-reveal="tip" data-tilt>
              <div data-layer={l} className="on-colour tilt sheen relative rounded-3xl bg-(--c) p-7 md:p-11">
                <h3 className="display text-5xl md:text-7xl">{LAYER_LABELS[l]}</h3>
                <p className="mt-4 text-xl md:text-2xl">{lines[l]}</p>
                <ul className="mt-8 flex flex-wrap gap-2.5">
                  {skills[l].map((name) => (
                    <li
                      key={name}
                      className={`rounded-lg px-3.5 py-1.5 text-lg font-semibold transition-transform duration-300 ease-glide hover:-translate-y-1 hover:rotate-[-2deg] ${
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
