"use client";

import { MoonIcon, SunIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { PANEL_THEME_COOKIE, type PanelTheme } from "@/lib/panel-theme";

const BAR: Record<PanelTheme, string> = { light: "#eef3f8", dark: "#0a1033" };

/** Puts the theme on the page itself too, so menus, dialogs and toasts (drawn outside the panel) match it, and colours the browser's bar. */
function applyToPage(theme: PanelTheme) {
  document.documentElement.dataset.theme = theme;
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute("content", BAR[theme]));
}

/** The public site's own choice, put back when you leave the admin or the portal for the site. */
function siteTheme(): PanelTheme {
  try {
    const saved = localStorage.getItem("theme");
    if (saved === "dark" || saved === "light") return saved;
  } catch {
    // Storage can be blocked; the system's choice is used then.
  }
  return matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

/** Keeps the whole page in the panel's theme while the admin or a portal is open. Drawn once by their layouts. */
export function PanelThemeSync({ theme }: { theme: PanelTheme }) {
  useEffect(() => {
    applyToPage(theme);
    return () => applyToPage(siteTheme());
  }, [theme]);
  return null;
}

/** Switches the admin or the portal between light and dark. The choice is kept for a year in this browser. */
export function ThemeSwitch({ theme }: { theme: PanelTheme }) {
  const [current, setCurrent] = useState(theme);
  const next: PanelTheme = current === "dark" ? "light" : "dark";
  const label = next === "dark" ? "Switch to dark mode" : "Switch to light mode";

  function toggle() {
    const secure = location.protocol === "https:" ? "; secure" : "";
    document.cookie = `${PANEL_THEME_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax${secure}`;
    document.querySelectorAll("[data-panel]").forEach((el) => el.setAttribute("data-theme", next));
    applyToPage(next);
    setCurrent(next);
  }

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button type="button" variant="ghost" size="icon" onClick={toggle} aria-label={label}>
          {current === "dark" ? <SunIcon aria-hidden="true" /> : <MoonIcon aria-hidden="true" />}
        </Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}
