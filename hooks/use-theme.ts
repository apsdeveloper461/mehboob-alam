"use client";

import { useSyncExternalStore } from "react";

export type Theme = "light" | "dark";

/** Follows the site's own light/dark switch (data-theme on <html>), set by the head script and the theme toggle. */
function subscribe(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  return () => observer.disconnect();
}

const read = (): Theme => (document.documentElement.dataset.theme === "dark" ? "dark" : "light");

export function useTheme(): Theme {
  return useSyncExternalStore(subscribe, read, () => "light");
}
