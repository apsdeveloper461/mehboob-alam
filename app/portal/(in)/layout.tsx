import { cookies } from "next/headers";
import Link from "next/link";
import { ThemeSwitch } from "@/components/blocks/theme-switch";
import { PortalNav, SignOutButton } from "@/components/portal/portal-ui";
import { StarMark } from "@/components/site/star-mark";
import { requirePortal } from "@/lib/portal/auth";
import { portalPages } from "@/lib/portal/pages";
import { PANEL_THEME_COOKIE, toPanelTheme } from "@/lib/panel-theme";

/** The frame of every signed-in portal page: who is signed in, their dashboards, the light/dark switch, and sign out. */
export default async function PortalShell({ children }: { children: React.ReactNode }) {
  const [user, jar] = await Promise.all([requirePortal(), cookies()]);
  const pages = portalPages(user.roles);
  return (
    <>
      <header className="border-b bg-background">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-5 py-2">
          <Link href="/portal" className="flex shrink-0 items-center gap-2 font-semibold">
            <StarMark className="size-5" />
            Mehboob Alam
          </Link>
          <span className="ml-auto hidden truncate text-sm text-muted-foreground sm:block">{user.email}</span>
          <ThemeSwitch theme={toPanelTheme(jar.get(PANEL_THEME_COOKIE)?.value)} />
          <SignOutButton />
        </div>
        <div className="mx-auto max-w-6xl px-5">
          <PortalNav items={pages.map(({ href, label }) => ({ href, label }))} />
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-5 py-8">{children}</main>
    </>
  );
}
