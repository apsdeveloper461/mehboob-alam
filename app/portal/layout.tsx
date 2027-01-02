import type { Metadata } from "next";
import { cookies } from "next/headers";
import { PanelThemeSync } from "@/components/blocks/theme-switch";
import { PANEL_THEME_COOKIE, toPanelTheme } from "@/lib/panel-theme";

export const metadata: Metadata = {
  title: { default: "Your dashboard", template: "%s | Mehboob Alam" },
  robots: { index: false, follow: false },
};

/** Who is signed in is checked on every visit, and each page gets its own script nonce. */
export const dynamic = "force-dynamic";

/** Partners, the team and clients sign in here. It keeps its own light or dark choice (the switch in the header), whatever theme the site is in. */
export default async function PortalRoot({ children }: { children: React.ReactNode }) {
  const theme = toPanelTheme((await cookies()).get(PANEL_THEME_COOKIE)?.value);
  return (
    <div data-panel data-theme={theme} className="min-h-dvh bg-glaze text-ink">
      <PanelThemeSync theme={theme} />
      {children}
    </div>
  );
}
