"use client";

import { useEffect, useRef } from "react";
import { star } from "@/lib/tiles";

const COLS = 9;
const ROWS = 9;
const COLOURS = ["var(--color-saffron)", "var(--color-turquoise)", "#fff", "var(--color-pomegranate)", "#5f7ff0"];

/** A wall of star tiles that turn as the pointer passes over them. */
export function TileWall({ className }: { className?: string }) {
  const wall = useRef<SVGSVGElement>(null);

  useEffect(() => {
    const el = wall.current;
    if (!el || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const stars = [...el.querySelectorAll<SVGGElement>("[data-star]")];
    const turns = new Array(stars.length).fill(0);
    let last = -1;

    // A wave crosses the wall from the bottom corner when it first comes into view.
    const watcher = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      watcher.disconnect();
      stars.forEach((s, i) => {
        turns[i] += 180;
        s.style.transitionDelay = `${Math.hypot(i % COLS, ROWS - 1 - Math.floor(i / COLS)) * 85}ms`;
        s.style.setProperty("--turn", `${turns[i]}deg`);
      });
    }, { threshold: 0.35 });
    watcher.observe(el);

    const turnAt = (col: number, row: number) => {
      const centre = row * COLS + col;
      if (centre === last) return;
      last = centre;
      stars.forEach((s, i) => {
        const d = Math.hypot((i % COLS) - col, Math.floor(i / COLS) - row);
        if (d > 2.3) return;
        turns[i] += d < 0.5 ? 180 : 90;
        s.style.transitionDelay = `${d * 70}ms`;
        s.style.setProperty("--turn", `${turns[i]}deg`);
      });
    };

    const move = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      turnAt(
        Math.min(COLS - 1, Math.max(0, Math.floor(((e.clientX - r.left) / r.width) * COLS))),
        Math.min(ROWS - 1, Math.max(0, Math.floor(((e.clientY - r.top) / r.height) * ROWS))),
      );
    };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerdown", move);
    return () => {
      watcher.disconnect();
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerdown", move);
    };
  }, []);

  return (
    <svg ref={wall} viewBox={`0 0 ${COLS * 100} ${ROWS * 100}`} aria-hidden="true" className={className}>
      <defs>
        <path id="wall-star" d={star(0, 0, 50)} />
      </defs>
      {Array.from({ length: COLS * ROWS }, (_, i) => {
        const col = i % COLS;
        const row = Math.floor(i / COLS);
        const x = Math.abs(col - (COLS - 1) / 2);
        const y = Math.abs(row - (ROWS - 1) / 2);
        const ring = Math.max(x, y);
        const outer = COLOURS[(ring + ((x + y) % 2 ? 2 : 0)) % COLOURS.length];
        const inner = COLOURS[(ring * 2 + 1 + (x === y ? 1 : 0)) % COLOURS.length];
        return (
          <g key={i} transform={`translate(${col * 100 + 50} ${row * 100 + 50})`}>
            <g data-star className="star">
              <use href="#wall-star" fill={outer} />
              <use href="#wall-star" transform="scale(0.56)" fill={inner === outer ? "var(--color-night)" : inner} />
              <use href="#wall-star" transform="scale(0.24)" fill="var(--color-night)" />
            </g>
          </g>
        );
      })}
    </svg>
  );
}
