"use client";

import { useMotionValueEvent, useScroll } from "motion/react";
import { Fragment, useRef } from "react";

/** Paragraphs whose words light up one after another as they're scrolled through. */
export function LitText({ text, className }: { text: string; className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const lit = useRef(0);
  const { scrollYProgress } = useScroll({ target: box, offset: ["start 82%", "end 48%"] });

  useMotionValueEvent(scrollYProgress, "change", (p) => {
    const words = box.current?.querySelectorAll<HTMLElement>(".lit-word");
    if (!words) return;
    const goal = Math.round(p * words.length);
    for (let i = Math.min(goal, lit.current); i < Math.max(goal, lit.current); i++) words[i].toggleAttribute("data-lit", i < goal);
    lit.current = goal;
  });

  return (
    <div ref={box} className={className}>
      {text.split(/\n{2,}/).map((paragraph) => (
        <p key={paragraph}>
          {paragraph.split(/\s+/).map((word, i) => (
            <Fragment key={i}>
              <span className="lit-word">{word}</span>{" "}
            </Fragment>
          ))}
        </p>
      ))}
    </div>
  );
}
