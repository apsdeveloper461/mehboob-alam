"use client";

import { getCalApi } from "@calcom/embed-react";

/** One name for every calendar on the site, so the pop-up and the page calendar share their settings. */
export const CAL_NS = "call";

/**
 * The site's own colours, in each theme, so the calendar looks like part of the
 * page: cobalt for the chosen day, paper behind it, glaze for the day buttons,
 * and the site's ink and lines.
 */
const BRAND = {
  light: {
    "cal-brand": "#2347c9",
    "cal-brand-emphasis": "#17308f",
    "cal-brand-text": "#ffffff",
    "cal-bg": "#ffffff",
    "cal-bg-muted": "#eef3f8",
    "cal-bg-subtle": "#eef3f8",
    "cal-bg-emphasis": "#dfe7f2",
    "cal-border": "#c8d4e6",
    "cal-border-subtle": "#c8d4e6",
    "cal-text": "#12205a",
    "cal-text-emphasis": "#12205a",
    "cal-text-subtle": "#4a5a8c",
    "cal-text-muted": "#4a5a8c",
  },
  dark: {
    "cal-brand": "#7d97ff",
    "cal-brand-emphasis": "#a3b5ff",
    "cal-brand-text": "#0a1033",
    "cal-bg": "#121a47",
    "cal-bg-muted": "#0a1033",
    "cal-bg-subtle": "#1a2458",
    "cal-bg-emphasis": "#24306b",
    "cal-border": "#2b376f",
    "cal-border-subtle": "#2b376f",
    "cal-text": "#eef2ff",
    "cal-text-emphasis": "#eef2ff",
    "cal-text-subtle": "#aab6e0",
    "cal-text-muted": "#aab6e0",
  },
};

export type CalTheme = "light" | "dark";

export const pageTheme = (): CalTheme => (document.documentElement.dataset.theme === "dark" ? "dark" : "light");

/** Loads Cal.com's script the first time, then styles every calendar to match the page. */
export async function calendar(theme: CalTheme = pageTheme()) {
  const cal = await getCalApi({ namespace: CAL_NS });
  cal("ui", { theme, cssVarsPerTheme: BRAND, hideEventTypeDetails: false, layout: "month_view" });
  return cal;
}

/** Calls back whenever the site's light/dark switch changes the theme. */
export function watchTheme(change: (theme: CalTheme) => void) {
  const watcher = new MutationObserver(() => change(pageTheme()));
  watcher.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  return () => watcher.disconnect();
}
