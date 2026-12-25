"use client";

import { useEffect, useRef, useState } from "react";

/** Marks itself with data-in once it scrolls into view. CSS does the rest. */
export function InView({ className, children }: { className?: string; children: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      setSeen(true);
      observer.disconnect();
    }, { rootMargin: "0px 0px -20% 0px" });
    if (box.current) observer.observe(box.current);
    return () => observer.disconnect();
  }, []);
  return (
    <div ref={box} data-in={seen} className={className}>
      {children}
    </div>
  );
}
