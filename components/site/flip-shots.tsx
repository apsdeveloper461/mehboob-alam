"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";

const EVERY = 1100;

/** Flips through a project's screens while the pointer rests on its card. The screens load on the first hover. */
export function FlipShots({ shots, sizes }: { shots: string[]; sizes: string }) {
  const box = useRef<HTMLSpanElement>(null);
  const [wanted, setWanted] = useState(false);
  const [at, setAt] = useState(-1);

  useEffect(() => {
    const card = box.current?.closest("a");
    if (!card || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const stop = new AbortController();
    let timer = 0;
    card.addEventListener("pointerenter", (e) => {
      if (e.pointerType !== "mouse") return;
      setWanted(true);
      timer = window.setInterval(() => setAt((n) => (n + 1 >= shots.length ? -1 : n + 1)), EVERY);
    }, { signal: stop.signal });
    card.addEventListener("pointerleave", () => {
      clearInterval(timer);
      setAt(-1);
    }, { signal: stop.signal });
    return () => {
      stop.abort();
      clearInterval(timer);
    };
  }, [shots.length]);

  return (
    <span ref={box} aria-hidden="true" className="absolute inset-0">
      {wanted &&
        shots.map((src, i) => (
          <span key={src} className="flip-shot" data-on={i <= at || undefined}>
            <Image src={src} alt="" fill sizes={sizes} className="object-cover object-top" />
          </span>
        ))}
      <span className="flip-pips">
        {[-1, ...shots.keys()].map((i) => (
          <span key={i} data-on={i === at || undefined} />
        ))}
      </span>
    </span>
  );
}
