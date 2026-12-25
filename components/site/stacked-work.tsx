"use client";

import { motion, useScroll, useTransform, type MotionValue } from "motion/react";
import { Children, useRef, type CSSProperties, type ReactNode } from "react";

function Panel({ children, i, n, progress }: { children: ReactNode; i: number; n: number; progress: MotionValue<number> }) {
  const last = i === n - 1;
  const start = n > 1 ? i / (n - 1) : 0;
  const next = n > 1 ? Math.min(1, (i + 1) / (n - 1)) : 1;
  const scale = useTransform(progress, last ? [0, 1] : [start, 1], last ? [1, 1] : [1, 1 - (n - 1 - i) * 0.026]);
  const dim = useTransform(progress, last ? [0, 1] : [start, next], last ? [0, 0] : [0, 0.55]);
  // Passed on as variables, because the stylesheet only piles the panels up where a whole one fits on the screen.
  return (
    <li className="panel-slot" style={{ "--i": i } as CSSProperties}>
      <motion.div className="panel" style={{ "--scale": scale, "--dim": dim } as unknown as CSSProperties}>
        {children}
        <span className="panel-dim" aria-hidden="true" />
      </motion.div>
    </li>
  );
}

/** Panels that slide over one another as you scroll, each one settling onto the pile. */
export function StackedWork({ children }: { children: ReactNode }) {
  const list = useRef<HTMLOListElement>(null);
  const { scrollYProgress } = useScroll({ target: list, offset: ["start 96px", "end end"] });
  const panels = Children.toArray(children);
  return (
    <ol ref={list} className="space-y-8 md:space-y-16">
      {panels.map((panel, i) => (
        <Panel key={i} i={i} n={panels.length} progress={scrollYProgress}>
          {panel}
        </Panel>
      ))}
    </ol>
  );
}
