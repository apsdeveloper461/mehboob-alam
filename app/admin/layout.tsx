import type { Metadata } from "next";
import { cookies } from "next/headers";
import { PanelThemeSync } from "@/components/blocks/theme-switch";
import { PANEL_THEME_COOKIE, toPanelTheme } from "@/lib/panel-theme";

export const metadata: Metadata = {
  title: { default: "Portfolio CMS", template: "%s | Portfolio CMS" },
  robots: { index: false, follow: false },
};

/** Checked on every visit. Otherwise a build made before the password was set would keep everyone out. */
export const dynamic = "force-dynamic";

/** The CMS keeps its own light or dark choice (the switch in the top bar), whatever theme the site is in. */
export default async function AdminRoot({ children }: { children: React.ReactNode }) {
  const theme = toPanelTheme((await cookies()).get(PANEL_THEME_COOKIE)?.value);
  return (
    <div data-panel data-theme={theme} className="min-h-dvh bg-glaze text-ink">
      <PanelThemeSync theme={theme} />
      {children}
    </div>
  );
}
