"use client";

import { motion, useMotionValue, useScroll, useSpring, useTransform, type MotionValue } from "motion/react";
import Image from "next/image";
import Link from "next/link";
import { useRef } from "react";

export type ReelItem = { slug: string; title: string; cover: string };

/** Two rows of project pictures that slide past each other as the page scrolls. */
export function ProjectReel({ items }: { items: ReelItem[] }) {
  const box = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: box, offset: ["start end", "end start"] });
  const smooth = useSpring(scrollYProgress, { stiffness: 110, damping: 26, mass: 0.4 });
  const half = Math.ceil(items.length / 2);
  return (
    <div ref={box} className="reel space-y-4 md:space-y-6">
      <Row items={items.slice(0, half)} progress={smooth} />
      <Row items={items.slice(half)} progress={smooth} back />
    </div>
  );
}

function Row({ items, progress, back }: { items: ReelItem[]; progress: MotionValue<number>; back?: boolean }) {
  const row = useRef<HTMLUListElement>(null);
  // Extra shift that brings a picture into view when the keyboard reaches it.
  const nudge = useMotionValue(0);
  const x = useTransform(() => {
    const room = Math.max(0, (row.current?.scrollWidth ?? 0) - (row.current?.parentElement?.clientWidth ?? 0));
    const p = back ? 1 - progress.get() : progress.get();
    return -room * p + nudge.get();
  });
  return (
    <div className="overflow-clip [overflow-clip-margin:2rem]">
      <motion.ul
        ref={row}
        style={{ x }}
        className="flex w-max gap-4 px-5 md:gap-6"
        onFocus={(e) => {
          if (!e.target.matches(":focus-visible")) return;
          const r = e.target.getBoundingClientRect();
          const off = r.left < 20 ? 20 - r.left : r.right > innerWidth - 20 ? innerWidth - 20 - r.right : 0;
          if (off) nudge.set(nudge.get() + off);
        }}
        onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && nudge.set(0)}
      >
        {items.map((p) => (
          <li key={p.slug}>
            <Link href={`/work/${p.slug}`} className="reel-item group relative block w-[62vw] max-w-72 overflow-hidden rounded-2xl bg-line sm:max-w-88 lg:max-w-104">
              <span className="relative block aspect-[16/10]">
                <Image src={p.cover} alt="" fill sizes="(max-width: 640px) 18rem, 26rem" className="object-cover transition-transform duration-700 ease-glide group-hover:scale-108" />
              </span>
              <span className="reel-name">{p.title}</span>
            </Link>
          </li>
        ))}
      </motion.ul>
    </div>
  );
}
