"use client";

import { useEffect, useRef } from "react";
import { StarMark } from "./star-mark";

const LAYERS = ["interface", "api", "data", "services"];
/** How far a letter in the headline can be from the pointer and still lift. */
const REACH = 150;

/**
 * Everything that moves with the scroll or the pointer, driven from one place.
 * Server components only add attributes:
 *   data-reveal  comes in when scrolled into view ("left", "right", "tip", "open", "words", "chart", "digits")
 *   data-count   counts up to its own number
 *   data-tilt    leans towards the pointer (with class "tilt" or "sheen")
 *   data-magnet  is drawn to the pointer, and throws off a few tiles when pressed
 *   data-cursor  shows its text in a round label at the pointer
 *   data-letters holds the headline letters
 *   data-drift   a marquee that speeds up with the scroll
 */
export function Effects() {
  const bar = useRef<HTMLDivElement>(null);
  const label = useRef<HTMLDivElement>(null);
  const up = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const root = document.documentElement;
    (window as { __effects?: boolean }).__effects = true;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const mouse = matchMedia("(hover: hover) and (pointer: fine)").matches;
    const stop = new AbortController();
    const on = { signal: stop.signal, passive: true } as const;

    /* Reveals */
    const count = (el: HTMLElement) => {
      const goal = Number(el.dataset.count);
      if (still || !Number.isFinite(goal)) return;
      const began = performance.now();
      const step = (now: number) => {
        const t = Math.min(1, (now - began) / 1400);
        el.textContent = String(Math.round(goal * (1 - (1 - t) ** 4)));
        if (t < 1 && !stop.signal.aborted) requestAnimationFrame(step);
        else el.textContent = String(goal);
      };
      requestAnimationFrame(step);
    };
    const seen = new IntersectionObserver(
      (entries) => {
        for (const { target, isIntersecting } of entries) {
          if (!isIntersecting) continue;
          seen.unobserve(target);
          target.setAttribute("data-in", "");
          target.querySelectorAll<HTMLElement>("[data-count]").forEach(count);
        }
      },
      { rootMargin: "0px 0px -9% 0px", threshold: 0.05 },
    );
    const watch = () => document.querySelectorAll("[data-reveal]:not([data-in])").forEach((el) => seen.observe(el));
    watch();
    let queued = 0;
    const added = new MutationObserver(() => {
      queued ||= requestAnimationFrame(() => {
        queued = 0;
        watch();
      });
    });
    added.observe(document.body, { childList: true, subtree: true });

    /* Progress bar and marquee speed */
    let lastY = scrollY;
    let push = 0;
    let settling = 0;
    let lean = 1;
    let seenY = scrollY;
    const drift = () => {
      push *= 0.92;
      settling = push > 0.02 ? requestAnimationFrame(drift) : 0;
      // Rows lean into the movement while the page is moving fast. Set only on what
      // tilts, and not inherited, or everything inside would be restyled each frame.
      const slant = settling ? (push * lean).toFixed(2) : "0";
      document.querySelectorAll<HTMLElement>(".marquee-track > *, .reel-item").forEach((el) => el.style.setProperty("--lean", slant));
      document.querySelectorAll("[data-drift]").forEach((el) => el.getAnimations().forEach((a) => (a.playbackRate = 1 + push)));
    };
    const progress = () => {
      const room = root.scrollHeight - innerHeight;
      const done = room > 0 ? scrollY / room : 0;
      if (bar.current) bar.current.style.clipPath = `inset(0 ${100 - done * 100}% 0 0)`;
      if (up.current) {
        up.current.style.setProperty("--done", done.toFixed(3));
        // Out of the way of the contact form, which ends the page. Small screens only get it on the way up.
        const wanted = innerWidth >= 1024 || scrollY < seenY;
        if (Math.abs(scrollY - seenY) > 6 || innerWidth >= 1024) {
          up.current.toggleAttribute("data-on", wanted && scrollY > innerHeight * 1.2 && room - scrollY > innerHeight * 1.1);
          seenY = scrollY;
        }
      }
      if (!still) {
        if (scrollY !== lastY) lean = scrollY > lastY ? 1 : -1;
        push = Math.min(7, push + Math.abs(scrollY - lastY) / 60);
        settling ||= requestAnimationFrame(drift);
      }
      lastY = scrollY;
    };
    progress();
    addEventListener("scroll", progress, on);
    addEventListener("resize", progress, on);

    /* Tiles thrown off by a pressed button */
    if (!still) {
      addEventListener(
        "click",
        (e) => {
          const from = e.target instanceof Element ? e.target.closest("[data-magnet]") : null;
          if (!from || !e.clientX) return;
          for (let i = 0; i < 10; i++) {
            const tile = document.createElement("span");
            tile.className = "spark";
            tile.dataset.layer = LAYERS[i % 4];
            tile.style.left = `${e.clientX}px`;
            tile.style.top = `${e.clientY}px`;
            document.body.append(tile);
            const angle = (i / 10) * Math.PI * 2 + Math.random() * 0.5;
            const far = 50 + Math.random() * 60;
            tile
              .animate(
                [
                  { transform: "translate(-50%, -50%) scale(0.2)", opacity: 1 },
                  { transform: `translate(calc(-50% + ${Math.cos(angle) * far}px), calc(-50% + ${Math.sin(angle) * far}px)) rotate(200deg) scale(1)`, opacity: 1, offset: 0.55 },
                  { transform: `translate(calc(-50% + ${Math.cos(angle) * far * 1.2}px), calc(-50% + ${Math.sin(angle) * far * 1.2 + 46}px)) rotate(320deg) scale(0)`, opacity: 0 },
                ],
                { duration: 720 + Math.random() * 260, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
              )
              .finished.finally(() => tile.remove());
          }
        },
        on,
      );
    }

    /* Pointer */
    let tilted: HTMLElement | null = null;
    let pulled: HTMLElement | null = null;
    const rest = (el: HTMLElement | null, ...names: string[]) => names.forEach((n) => el?.style.removeProperty(n));
    let letters: { el: HTMLElement; x: number; y: number }[] = [];
    const measure = () => {
      letters = [...document.querySelectorAll<HTMLElement>("[data-letters] .letter")].map((el) => {
        const r = el.getBoundingClientRect();
        return { el, x: r.left + scrollX + r.width / 2, y: r.top + scrollY + r.height / 2 };
      });
    };
    let at = { x: 0, y: 0 };
    let spot = { x: 0, y: 0 };
    let following = 0;
    const follow = () => {
      spot = { x: spot.x + (at.x - spot.x) * 0.2, y: spot.y + (at.y - spot.y) * 0.2 };
      if (label.current) label.current.style.translate = `${spot.x}px ${spot.y}px`;
      following = label.current?.hasAttribute("data-on") ? requestAnimationFrame(follow) : 0;
    };
    const say = (text?: string) => {
      const el = label.current;
      if (!el) return;
      if (!text) return el.removeAttribute("data-on");
      el.textContent = text;
      if (!el.hasAttribute("data-on")) spot = { ...at };
      el.setAttribute("data-on", "");
      following ||= requestAnimationFrame(follow);
    };

    if (mouse && !still) {
      addEventListener(
        "pointermove",
        (e) => {
          const target = e.target instanceof Element ? e.target : null;
          at = { x: e.clientX, y: e.clientY };

          const tilt = target?.closest<HTMLElement>("[data-tilt]") ?? null;
          if (tilt !== tilted) rest(tilted, "--tx", "--ty");
          tilted = tilt;
          if (tilt) {
            const r = tilt.getBoundingClientRect();
            tilt.style.setProperty("--tx", ((e.clientX - r.left) / r.width - 0.5).toFixed(3));
            tilt.style.setProperty("--ty", ((e.clientY - r.top) / r.height - 0.5).toFixed(3));
          }

          const pull = target?.closest<HTMLElement>("[data-magnet]") ?? null;
          if (pull !== pulled) rest(pulled, "--mx", "--my");
          pulled = pull;
          if (pull) {
            const r = pull.getBoundingClientRect();
            pull.style.setProperty("--mx", `${((e.clientX - r.left - r.width / 2) * 0.22).toFixed(1)}px`);
            pull.style.setProperty("--my", `${((e.clientY - r.top - r.height / 2) * 0.28).toFixed(1)}px`);
          }

          say(target?.closest<HTMLElement>("[data-cursor]")?.dataset.cursor);

          if (scrollY < innerHeight) {
            if (!letters[0]?.el.isConnected) measure();
            for (const l of letters) {
              const near = Math.max(0, 1 - Math.hypot(e.pageX - l.x, e.pageY - l.y) / REACH);
              if (near || l.el.style.length > 1) l.el.style.setProperty("--k", near.toFixed(2));
            }
          }
        },
        on,
      );
      root.addEventListener("pointerleave", () => {
        rest(tilted, "--tx", "--ty");
        rest(pulled, "--mx", "--my");
        letters.forEach((l) => l.el.style.removeProperty("--k"));
        say();
      }, on);
      addEventListener("scroll", () => say(), on);
      addEventListener("resize", () => (letters = []), on);
      // Rows fill from whichever edge the pointer crossed.
      const edge = (e: PointerEvent) => {
        const row = e.target instanceof Element ? e.target.closest<HTMLElement>(".fill-row") : null;
        if (!row || (e.relatedTarget instanceof Node && row.contains(e.relatedTarget))) return;
        const r = row.getBoundingClientRect();
        row.style.setProperty("--from", e.clientY < r.top + r.height / 2 ? "0%" : "100%");
      };
      document.addEventListener("pointerover", edge, on);
      document.addEventListener("pointerout", edge, on);
    }

    return () => {
      stop.abort();
      seen.disconnect();
      added.disconnect();
      cancelAnimationFrame(queued);
      cancelAnimationFrame(settling);
      cancelAnimationFrame(following);
    };
  }, []);

  return (
    <>
      <div ref={bar} aria-hidden="true" className="pointer-events-none fixed inset-x-0 top-0 z-60 flex h-1" style={{ clipPath: "inset(0 100% 0 0)" }}>
        {LAYERS.map((l) => (
          <span key={l} data-layer={l} className="flex-1 bg-(--c)" />
        ))}
      </div>
      <div ref={label} aria-hidden="true" className="cursor-label" />
      <button ref={up} type="button" className="to-top" onClick={() => scrollTo({ top: 0 })}>
        <span className="sr-only">Back to the top</span>
        <StarMark className="size-5" />
      </button>
    </>
  );
}
