"use client";

import { getCalApi } from "@calcom/embed-react";

/** One name for every calendar on the site, so the pop-up and the page calendar share their settings. */
export const CAL_NS = "call";

/** The site's cobalt, in each theme, as the calendar's main colour. */
const BRAND = { light: { "cal-brand": "#2347c9" }, dark: { "cal-brand": "#7d97ff" } };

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
