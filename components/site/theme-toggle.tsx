"use client";

import { useEffect } from "react";

const BAR = { light: "#eef3f8", dark: "#0a1033" };
/** Colours the browser's own bar to match. */
const tint = (theme: keyof typeof BAR) =>
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute("content", BAR[theme]));

/** Switches theme, with the new one opening as a circle from the button. */
export function ThemeToggle({ className = "" }: { className?: string }) {
  // A saved choice can differ from the system's, which is all the server could go by.
  useEffect(() => tint(document.documentElement.dataset.theme === "dark" ? "dark" : "light"), []);

  async function toggle(event: React.MouseEvent<HTMLButtonElement>) {
    const root = document.documentElement;
    const next = root.dataset.theme === "dark" ? "light" : "dark";
    const apply = () => {
      root.dataset.theme = next;
      tint(next);
      try {
        localStorage.setItem("theme", next);
      } catch {
        // Storage can be blocked. The choice then lasts until the page is closed.
      }
    };
    if (!document.startViewTransition || !root.dataset.motion) return apply();

    const box = event.currentTarget.getBoundingClientRect();
    const x = box.left + box.width / 2;
    const y = box.top + box.height / 2;
    const reach = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    root.dataset.switching = "";
    const change = document.startViewTransition(apply);
    try {
      await change.ready;
      root.animate(
        { clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${reach}px at ${x}px ${y}px)`] },
        { duration: 650, easing: "cubic-bezier(0.22, 1, 0.36, 1)", pseudoElement: "::view-transition-new(root)" },
      );
      await change.finished;
    } catch {
      // Another transition took over. The theme has still changed.
    } finally {
      delete root.dataset.switching;
    }
  }

  return (
    <button type="button" onClick={toggle} data-magnet className={`grid size-11 place-items-center rounded-full transition-colors hover:bg-line/60 ${className}`}>
      <span className="sr-only when-light">Switch to dark mode</span>
      <span className="sr-only when-dark">Switch to light mode</span>
      <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
        <mask id="theme-bite">
          <rect width="24" height="24" fill="#fff" />
          <circle className="theme-bite" cx="17" cy="8" r="6.4" fill="#000" />
        </mask>
        <g className="theme-sun-rays">
          <path d="M12 2.2v2M12 19.8v2M2.2 12h2M19.8 12h2M5.1 5.1l1.4 1.4M17.5 17.5l1.4 1.4M5.1 18.9l1.4-1.4M17.5 6.5l1.4-1.4" />
        </g>
        <g mask="url(#theme-bite)">
          <circle className="theme-core" cx="12" cy="12" r="4.8" fill="currentColor" stroke="none" />
        </g>
      </svg>
    </button>
  );
}
