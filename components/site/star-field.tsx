"use client";

import { useEffect, useRef } from "react";

const GAP = 58;
const REACH = 190;
const COLOURS = ["#5b7cff", "#0f9d9a", "#f4b223", "#d23c5b"];

/** Eight-pointed star around the origin, one unit in radius. */
const OUTLINE = Array.from({ length: 16 }, (_, i) => {
  const r = i % 2 ? 0.7654 : 1;
  return [Math.cos((i * Math.PI) / 8) * r, Math.sin((i * Math.PI) / 8) * r] as const;
});

type Star = { x: number; y: number; heat: number; turn: number; colour: string };
type Ring = { x: number; y: number; born: number };

/**
 * A floor of small tiles behind the top of the home page. They turn and colour
 * near the pointer, and a tap or click sends a ring through them. None sit
 * behind text. Nothing is drawn while nothing moves.
 */
export function StarField({ className }: { className?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const el = canvas.current;
    const area = el?.parentElement;
    const pen = el?.getContext("2d");
    if (!el || !area || !pen) return;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const stop = new AbortController();
    let stars: Star[] = [];
    let rings: Ring[] = [];
    let at: { x: number; y: number } | null = null;
    let width = 0;
    let height = 0;
    let frame = 0;
    let seen = true;

    const draw = (now: number) => {
      frame = 0;
      const base = getComputedStyle(el).color;
      const reach = Math.hypot(width, height);
      rings = rings.filter((r) => (now - r.born) * 0.75 < reach + 200);
      let busy = rings.length > 0;
      pen.clearRect(0, 0, width, height);
      for (const s of stars) {
        let goal = at ? Math.max(0, 1 - Math.hypot(at.x - s.x, at.y - s.y) / REACH) : 0;
        for (const r of rings) {
          const off = Math.abs(Math.hypot(r.x - s.x, r.y - s.y) - (now - r.born) * 0.75);
          goal = Math.max(goal, 1 - off / 90);
        }
        s.heat += (goal - s.heat) * (goal > s.heat ? 0.24 : 0.07);
        if (s.heat > 0.01) busy = true;
        else s.heat = 0;
        s.turn += s.heat * 0.09;
        const size = 4 + s.heat * 11;
        const cos = Math.cos(s.turn) * size;
        const sin = Math.sin(s.turn) * size;
        pen.beginPath();
        for (const [px, py] of OUTLINE) pen.lineTo(s.x + px * cos - py * sin, s.y + px * sin + py * cos);
        pen.closePath();
        pen.globalAlpha = 0.5 + s.heat * 0.4;
        pen.fillStyle = s.heat > 0.06 ? s.colour : base;
        pen.fill();
      }
      pen.globalAlpha = 1;
      if (busy && seen && !still) frame = requestAnimationFrame(draw);
    };
    const wake = () => (frame ||= requestAnimationFrame(draw));

    const size = () => {
      width = area.clientWidth;
      height = area.clientHeight;
      const ratio = Math.min(2, devicePixelRatio);
      el.width = width * ratio;
      el.height = height * ratio;
      pen.setTransform(ratio, 0, 0, ratio, 0, 0);
      const cols = Math.ceil(width / GAP);
      const rows = Math.ceil(height / GAP);
      const home = el.getBoundingClientRect();
      const text = [...area.querySelectorAll("h1, p, .btn")].map((e) => e.getBoundingClientRect());
      const clear = ({ x, y }: Star) =>
        text.every((r) => x < r.left - home.left - 14 || x > r.right - home.left + 14 || y < r.top - home.top - 14 || y > r.bottom - home.top + 14);
      stars = Array.from({ length: cols * rows }, (_, i) => {
        const col = i % cols;
        const row = Math.floor(i / cols);
        return { x: (col + (row % 2 ? 1 : 0.5)) * GAP, y: (row + 0.5) * GAP, heat: 0, turn: 0, colour: COLOURS[(col + row * 3) % 4] };
      }).filter(clear);
      wake();
    };
    const sized = new ResizeObserver(size);
    sized.observe(area);
    // The headline takes up a different space once its own font has loaded.
    document.fonts.ready.then(() => !stop.signal.aborted && size());
    // The theme changes the resting colour.
    const themed = new MutationObserver(wake);
    themed.observe(document.documentElement, { attributeFilter: ["data-theme"] });
    const watcher = new IntersectionObserver(([entry]) => {
      seen = entry.isIntersecting;
      if (seen) wake();
    });
    watcher.observe(area);

    if (!still) {
      const on = { signal: stop.signal, passive: true } as const;
      const place = (e: PointerEvent) => {
        const r = el.getBoundingClientRect();
        return { x: e.clientX - r.left, y: e.clientY - r.top };
      };
      area.addEventListener("pointermove", (e) => {
        if (e.pointerType !== "mouse") return;
        at = place(e);
        wake();
      }, on);
      area.addEventListener("pointerleave", () => (at = null), on);
      area.addEventListener("pointerdown", (e) => {
        rings.push({ ...place(e), born: performance.now() });
        wake();
      }, on);
      // One ring as the page opens, from where the photo is.
      const hello = setTimeout(() => {
        rings.push({ x: width * (width > 768 ? 0.78 : 0.5), y: height * (width > 768 ? 0.45 : 0.75), born: performance.now() });
        wake();
      }, 900);
      stop.signal.addEventListener("abort", () => clearTimeout(hello));
    }
    return () => {
      stop.abort();
      sized.disconnect();
      themed.disconnect();
      watcher.disconnect();
      cancelAnimationFrame(frame);
    };
  }, []);

  return <canvas ref={canvas} aria-hidden="true" className={className} />;
}
